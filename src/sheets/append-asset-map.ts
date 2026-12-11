import type { sheets_v4 } from "googleapis";
import type { RadarSignal } from "../../schemas/morning-radar/models.js";
import { SHEET_TAB_ASSET_MAP, isSheetTabEmpty } from "./google-sheets.client.js";
import type { AppendResult } from "./append-events.js";

// ──────────────────────────────────────────────
// Nagłówek
// ──────────────────────────────────────────────

const HEADER = [
  "date",
  "eventUrl",
  "actor",
  "theme",
  "action",
  "asset",
  "assetClass",
  "expectedDirection",
  "confidence",
  "horizon",
  "reason",
  "reactionStatus",
  "reactionNotes",
];

/**
 * Zapisuje mapowanie assetów do zakładki AssetMap.
 * Jeden wiersz = jeden AssetImpact (wiele wierszy na RadarSignal).
 * Nagłówek dodawany tylko jeśli zakładka jest pusta.
 */
export async function appendAssetMap(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  signals: RadarSignal[],
): Promise<AppendResult> {
  try {
    const rows: (string | number | boolean)[][] = [];

    for (const signal of signals) {
      const { rawNews, classification, impacts, reactionCheck } = signal;

      for (const impact of impacts) {
        rows.push([
          rawNews.publishedAt,
          rawNews.url,
          classification.actor,
          classification.theme,
          classification.action,
          impact.asset,
          impact.assetClass,
          impact.expectedDirection,
          impact.confidence,
          impact.horizon,
          impact.reason,
          reactionCheck?.status ?? "not_checked",
          reactionCheck?.notes ?? "",
        ]);
      }
    }

    // Sprawdź czy zakładka jest pusta
    const isEmpty = await isSheetTabEmpty(
      sheets,
      spreadsheetId,
      SHEET_TAB_ASSET_MAP,
    );
    const values = isEmpty ? [HEADER, ...rows] : rows;

    if (values.length === 0) {
      return { success: true };
    }

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${SHEET_TAB_ASSET_MAP}!A:M`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });

    console.log(
      `✅ Google Sheets: zapisano ${rows.length} wierszy do "${SHEET_TAB_ASSET_MAP}"`,
    );
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nieznany błąd appendAssetMap";
    console.error(`❌ Google Sheets: błąd appendAssetMap:`, err);
    return { success: false, error: message };
  }
}