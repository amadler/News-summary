import type { sheets_v4 } from "googleapis";
import type { RadarSignal } from "../../schemas/morning-radar/models.js";
import { SHEET_TAB_EVENTS, isSheetTabEmpty } from "./google-sheets.client.js";

// ──────────────────────────────────────────────
// Typ wyniku
// ──────────────────────────────────────────────

export interface AppendResult {
  success: boolean;
  error?: string;
}

// ──────────────────────────────────────────────
// Nagłówek
// ──────────────────────────────────────────────

const HEADER = [
  "date",
  "fetchedAt",
  "source",
  "url",
  "title",
  "actor",
  "theme",
  "action",
  "summary",
  "eventStrength",
  "novelty",
  "concreteness",
  "sourceQuality",
  "isScheduled",
  "isMarketRelevant",
  "reason",
];

/**
 * Zapisuje sygnały do zakładki Events.
 * Jeden wiersz = jeden RadarSignal.
 * Nagłówek dodawany tylko jeśli zakładka jest pusta.
 */
export async function appendEvents(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  signals: RadarSignal[],
): Promise<AppendResult> {
  try {
    const rows = signals.map((signal) => {
      const { rawNews, classification } = signal;
      return [
        rawNews.publishedAt,
        rawNews.fetchedAt,
        rawNews.source,
        rawNews.url,
        rawNews.title,
        classification.actor,
        classification.theme,
        classification.action,
        classification.summary,
        classification.eventStrength,
        classification.novelty,
        classification.concreteness,
        classification.sourceQuality,
        classification.isScheduled ? "TRUE" : "FALSE",
        classification.isMarketRelevant ? "TRUE" : "FALSE",
        classification.reason,
      ];
    });

    // Sprawdź czy zakładka jest pusta (dodaj nagłówek tylko jeśli pusta)
    const isEmpty = await isSheetTabEmpty(sheets, spreadsheetId, SHEET_TAB_EVENTS);
    const values = isEmpty ? [HEADER, ...rows] : rows;

    if (values.length === 0) {
      return { success: true };
    }

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${SHEET_TAB_EVENTS}!A:P`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });

    console.log(
      `✅ Google Sheets: zapisano ${rows.length} wierszy do "${SHEET_TAB_EVENTS}"`,
    );
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nieznany błąd appendEvents";
    console.error(`❌ Google Sheets: błąd appendEvents:`, err);
    return { success: false, error: message };
  }
}