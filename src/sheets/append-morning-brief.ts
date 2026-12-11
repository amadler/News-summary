import type { sheets_v4 } from "googleapis";
import type { RadarSignal } from "../../schemas/morning-radar/models.js";
import {
  SHEET_TAB_MORNING_BRIEF,
  isSheetTabEmpty,
} from "./google-sheets.client.js";
import type { AppendResult } from "./append-events.js";

// ──────────────────────────────────────────────
// Nagłówek
// ──────────────────────────────────────────────

const HEADER = [
  "date",
  "rank",
  "headline",
  "actor",
  "theme",
  "shortSummary",
  "marketsToWatch",
  "expectedReaction",
  "whyItMatters",
  "riskNote",
  "sourceUrl",
];

/**
 * Wiersz rankingu do MorningBrief.
 */
interface BriefRow {
  date: string;
  rank: number;
  headline: string;
  actor: string;
  theme: string;
  shortSummary: string;
  marketsToWatch: string;
  expectedReaction: string;
  whyItMatters: string;
  riskNote: string;
  sourceUrl: string;
}

/**
 * Konstruuje MorningBriefRow z RadarSignal.
 */
function signalToBriefRow(signal: RadarSignal, rank: number): BriefRow {
  const { rawNews, classification, impacts, reactionCheck } = signal;

  // Unikalne asset nazwy
  const assetNames = [...new Set(impacts.map((i) => i.asset))];
  const marketsToWatch = assetNames.join(", ");

  // Oczekiwana reakcja: asset: direction (confidence)
  const expectedReaction = impacts
    .map((i) => `${i.asset}: ${i.expectedDirection} (${i.confidence}/5)`)
    .join("; ");

  return {
    date: rawNews.publishedAt,
    rank,
    headline: rawNews.title,
    actor: classification.actor,
    theme: classification.theme,
    shortSummary: classification.summary,
    marketsToWatch,
    expectedReaction,
    whyItMatters: classification.reason,
    riskNote: reactionCheck?.notes ?? "",
    sourceUrl: rawNews.url,
  };
}

/**
 * Zapisuje Morning Brief do zakładki MorningBrief.
 *
 * Ranking:
 * 1. isMarketRelevant=true → eventStrength malejąco → novelty malejąco
 * 2. Jeśli po filtrze jest < maxRows, uzupełnia isMarketRelevant=false
 *    z najwyższym eventStrength (malejąco) → novelty malejąco
 * 3. Nagłówek tylko jeśli zakładka jest pusta
 * 4. Jeśli błąd auth/problem — dopisuje wiersz błędu jako adnotację
 */
export async function appendMorningBrief(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  signals: RadarSignal[],
  maxRows: number,
): Promise<AppendResult> {
  try {
    // Podziel sygnały na isMarketRelevant=true i false
    const relevant = signals
      .filter((s) => s.classification.isMarketRelevant)
      .sort((a, b) => {
        // eventStrength malejąco, potem novelty malejąco
        const strengthDiff =
          b.classification.eventStrength - a.classification.eventStrength;
        if (strengthDiff !== 0) return strengthDiff;
        return b.classification.novelty - a.classification.novelty;
      });

    const nonRelevant = signals
      .filter((s) => !s.classification.isMarketRelevant)
      .sort((a, b) => {
        const strengthDiff =
          b.classification.eventStrength - a.classification.eventStrength;
        if (strengthDiff !== 0) return strengthDiff;
        return b.classification.novelty - a.classification.novelty;
      });

    // Weź relevant (max maxRows), potem uzupełnij nonRelevant
    const selected = [...relevant];
    if (selected.length < maxRows) {
      const fillCount = maxRows - selected.length;
      selected.push(...nonRelevant.slice(0, fillCount));
    }

    const ranked = selected.slice(0, maxRows);

    // Konstruuj wiersze
    const rows = ranked.map((signal, index) => {
      const row = signalToBriefRow(signal, index + 1);
      return [
        row.date,
        row.rank,
        row.headline,
        row.actor,
        row.theme,
        row.shortSummary,
        row.marketsToWatch,
        row.expectedReaction,
        row.whyItMatters,
        row.riskNote,
        row.sourceUrl,
      ];
    });

    // Sprawdź czy zakładka jest pusta
    const isEmpty = await isSheetTabEmpty(
      sheets,
      spreadsheetId,
      SHEET_TAB_MORNING_BRIEF,
    );
    const values = isEmpty ? [HEADER, ...rows] : rows;

    if (values.length === 0) {
      return { success: true };
    }

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${SHEET_TAB_MORNING_BRIEF}!A:K`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });

    console.log(
      `✅ Google Sheets: zapisano ${rows.length} wierszy do "${SHEET_TAB_MORNING_BRIEF}"`,
    );
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nieznany błąd appendMorningBrief";

    console.error(`❌ Google Sheets: błąd appendMorningBrief:`, err);

    // Próbuj dopisać wiersz błędu jako adnotację
    try {
      const errorRow = [
        [
          new Date().toISOString(),
          "ERROR",
          `Błąd generowania briefu: ${message}`,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        ],
      ];

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${SHEET_TAB_MORNING_BRIEF}!A:K`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: errorRow },
      });
    } catch {
      // Jeśli nawet adnotacja błędu się nie uda — ignoruj
    }

    return { success: false, error: message };
  }
}