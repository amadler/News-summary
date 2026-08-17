import { google, type sheets_v4 } from "googleapis";
import { env } from "../config/env.js";

// ──────────────────────────────────────────────
// Stałe nazwy zakładek
// ──────────────────────────────────────────────

export const SHEET_TAB_EVENTS = "Events";
export const SHEET_TAB_ASSET_MAP = "AssetMap";
export const SHEET_TAB_MORNING_BRIEF = "MorningBrief";

// ──────────────────────────────────────────────
// Typ zwracany przez initSheetsClient
// ──────────────────────────────────────────────

export interface SheetsClientResult {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
}

/**
 * Inicjalizuje autoryzowany klient Google Sheets API.
 * Używa Service Account credentials z env.
 */

// TODO: inicjalizacja GoogleSheets zabiera 25 minut. Wymyśleć jak inicjować dopiero na stepie z zapisem do sheets
export function initSheetsClient(): sheets_v4.Sheets | null {
  const { GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY } = env;

  if (!GOOGLE_SERVICE_ACCOUNT_EMAIL || !GOOGLE_PRIVATE_KEY) {
    console.warn(
      "⚠️  Google Sheets: brak GOOGLE_SERVICE_ACCOUNT_EMAIL lub GOOGLE_PRIVATE_KEY — sheets wyłączone",
    );
    return null;
  }

  try {
    const auth = new google.auth.JWT({
      email: GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    const sheets = google.sheets({ version: "v4", auth });
    return sheets;
  } catch (err) {
    console.error("❌ Google Sheets: błąd inicjalizacji auth:", err);
    return null;
  }
}

/**
 * Sprawdza, czy spreadsheet o podanym ID istnieje.
 */
export async function ensureSpreadsheet(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<boolean> {
  try {
    await sheets.spreadsheets.get({ spreadsheetId });
    return true;
  } catch (err) {
    console.warn(
      `⚠️  Google Sheets: spreadsheet ${spreadsheetId} nie istnieje lub jest niedostępny:`,
      err,
    );
    return false;
  }
}

/**
 * Sprawdza, czy zakładka o podanym tytule istnieje w spreadsheet.
 * Jeśli nie — tworzy ją.
 * Zwraca true jeśli zakładka istnieje (lub została utworzona).
 */
export async function ensureSheetTab(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  title: string,
): Promise<boolean> {
  try {
    // Pobierz listę zakładek
    const spreadsheet = await sheets.spreadsheets.get({
      spreadsheetId,
      ranges: [],
      includeGridData: false,
    });

    const sheetsList = spreadsheet.data.sheets ?? [];
    const exists = sheetsList.some(
      (sheet) => sheet.properties?.title === title,
    );

    if (exists) {
      return true;
    }

    // Utwórz nową zakładkę
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            addSheet: {
              properties: { title },
            },
          },
        ],
      },
    });

    console.log(`✅ Google Sheets: utworzono zakładkę "${title}"`);
    return true;
  } catch (err) {
    console.error(
      `❌ Google Sheets: błąd ensureSheetTab("${title}"):`,
      err,
    );
    return false;
  }
}

/**
 * Zwraca spreadsheetId — z env albo tworzy nowy spreadsheet.
 */
export async function getOrCreateSpreadsheet(
  sheets: sheets_v4.Sheets,
): Promise<string | null> {
  // Jeśli ID jest w env, użyj go
  if (env.GOOGLE_SHEETS_SPREADSHEET_ID) {
    const exists = await ensureSpreadsheet(
      sheets,
      env.GOOGLE_SHEETS_SPREADSHEET_ID,
    );
    if (exists) {
      return env.GOOGLE_SHEETS_SPREADSHEET_ID;
    }
    console.warn(
      `⚠️  Google Sheets: spreadsheet ${env.GOOGLE_SHEETS_SPREADSHEET_ID} z env nie istnieje — tworzę nowy`,
    );
  }

  // Utwórz nowy spreadsheet
  try {
    const response = await sheets.spreadsheets.create({
      requestBody: {
        properties: {
          title: `Morning Radar — ${new Date().toISOString().split("T")[0]}`,
        },
        sheets: [
          { properties: { title: SHEET_TAB_EVENTS } },
          { properties: { title: SHEET_TAB_ASSET_MAP } },
          { properties: { title: SHEET_TAB_MORNING_BRIEF } },
        ],
      },
    });

    const newId = response.data.spreadsheetId ?? null;
    if (newId) {
      console.log(`✅ Google Sheets: utworzono nowy spreadsheet ID=${newId}`);
    }
    return newId;
  } catch (err) {
    console.error("❌ Google Sheets: błąd tworzenia spreadsheet:", err);
    return null;
  }
}

/**
 * Sprawdza, czy zakładka jest pusta (nie ma wierszy poza ewentualnym nagłówkiem).
 */
export async function isSheetTabEmpty(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tabName: string,
): Promise<boolean> {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${tabName}!A1:Z1`,
    });
    const values = response.data.values;
    return !values || values.length === 0;
  } catch {
    // Jeśli błąd (zakładka nie istnieje), traktuj jako pustą
    return true;
  }
}

/**
 * Opcje formatowania zakładki.
 */
export interface FormatOptions {
  /** Liczba kolumn do auto-resize (np. 16 dla Events) */
  columnCount: number;
  /** 0-based indeksy kolumn, które mają zawijać tekst (summary, reason, itp.) */
  wrapColumns?: number[];
}

/**
 * Formatuje zakładkę arkusza:
 * - zamraża pierwszy wiersz (nagłówek)
 * - auto-resize wszystkich kolumn
 * - pogrubia nagłówek z ciemnym tłem
 * - włącza zawijanie tekstu w długich kolumnach
 * - dodaje naprzemienne kolory wierszy
 *
 * Wywoływane po zapisaniu danych, żeby auto-resize miał treść do wymierzenia.
 */
export async function formatSheetTab(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tabName: string,
  options: FormatOptions,
): Promise<boolean> {
  try {
    // 1. Pobierz metadata arkusza, żeby znaleźć sheetId
    const spreadsheet = await sheets.spreadsheets.get({
      spreadsheetId,
      ranges: [],
      includeGridData: false,
    });

    const sheet = spreadsheet.data.sheets?.find(
      (s) => s.properties?.title === tabName,
    );
    if (!sheet?.properties?.sheetId) {
      console.warn(`  ⚠️ Sheet "${tabName}" not found for formatting`);
      return false;
    }

    const sheetId = sheet.properties.sheetId;
    const { columnCount, wrapColumns } = options;

    const requests: sheets_v4.Schema$Request[] = [
      // ── Zamroź pierwszy wiersz ──
      {
        updateSheetProperties: {
          properties: {
            sheetId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: "gridProperties.frozenRowCount",
        },
      },
      // ── Auto-resize kolumn ──
      {
        autoResizeDimensions: {
          dimensions: {
            sheetId,
            dimension: "COLUMNS",
            startIndex: 0,
            endIndex: columnCount,
          },
        },
      },
      // ── Naprzemienne kolory wierszy (banding) ──
      // Jeśli arkusz ma już pasmowanie — aktualizuj; jeśli nie — dodaj
      ...(sheet.bandedRanges?.[0]
        ? [{
          updateBanding: {
            bandedRange: {
              bandedRangeId: sheet.bandedRanges[0].bandedRangeId,
              range: { sheetId, startRowIndex: 1 },
              rowProperties: {
                firstBandColor: { red: 0.95, green: 0.95, blue: 0.98 },
                secondBandColor: { red: 1, green: 1, blue: 1 },
              },
            },
            fields: "range,rowProperties",
          },
        }]
        : [{
          addBanding: {
            bandedRange: {
              range: { sheetId, startRowIndex: 1 },
              rowProperties: {
                firstBandColor: { red: 0.95, green: 0.95, blue: 0.98 },
                secondBandColor: { red: 1, green: 1, blue: 1 },
              },
            },
          },
        }]),
      // ── Nagłówek: bold + ciemne tło ──
      {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true, foregroundColorStyle: { rgbColor: { red: 1, green: 1, blue: 1 } } },
              backgroundColorStyle: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } },
            },
          },
          fields: "userEnteredFormat(textFormat.bold,textFormat.foregroundColorStyle,backgroundColorStyle)",
        },
      },
    ];

    // ── Zawijanie tekstu w wybranych kolumnach ──
    if (wrapColumns && wrapColumns.length > 0) {
      for (const colIndex of wrapColumns) {
        requests.push({
          repeatCell: {
            range: {
              sheetId,
              startColumnIndex: colIndex,
              endColumnIndex: colIndex + 1,
            },
            cell: {
              userEnteredFormat: { wrapStrategy: "WRAP" },
            },
            fields: "userEnteredFormat.wrapStrategy",
          },
        });
      }
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });

    console.log(`  ✅ Formatted sheet "${tabName}"`);
    return true;
  } catch (err) {
    console.warn(`  ⚠️ Could not format sheet "${tabName}":`, err);
    return false;
  }
}