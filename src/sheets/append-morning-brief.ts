import type { sheets_v4 } from "googleapis";
import type { RadarSignal } from "../../schemas/morning-radar/models.js";
import {
  SHEET_TAB_MORNING_BRIEF,
  isSheetTabEmpty,
} from "./google-sheets.client.js";
import type { AppendResult } from "./append-events.js";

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

function signalToBriefRow(signal: RadarSignal, rank: number): BriefRow {
  const { rawNews, classification, impacts, reactionCheck } = signal;
  const assetNames = [...new Set(impacts.map((i) => i.asset))];
  const marketsToWatch = assetNames.join(", ");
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

function sortByStrength(a: RadarSignal, b: RadarSignal): number {
  const strengthDiff = b.classification.eventStrength - a.classification.eventStrength;
  if (strengthDiff !== 0) return strengthDiff;
  return b.classification.novelty - a.classification.novelty;
}

function selectTopSignals(signals: RadarSignal[], maxRows: number): RadarSignal[] {
  const relevant = signals
    .filter((s) => s.classification.isMarketRelevant)
    .sort(sortByStrength);

  const nonRelevant = signals
    .filter((s) => !s.classification.isMarketRelevant)
    .sort(sortByStrength);

  const selected = [...relevant];
  if (selected.length < maxRows) {
    const fillCount = maxRows - selected.length;
    selected.push(...nonRelevant.slice(0, fillCount));
  }

  return selected.slice(0, maxRows);
}

function briefRowsToValues(rows: BriefRow[]): (string | number | boolean)[][] {
  return rows.map((row) => [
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
  ]);
}

async function appendErrorRow(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  message: string,
): Promise<void> {
  try {
    const errorRow = [
      [
        new Date().toISOString(),
        "ERROR",
        `Błąd generowania briefu: ${message}`,
        "", "", "", "", "", "", "", "",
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
    // Ignoruj błędy adnotacji
  }
}

export async function appendMorningBrief(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  signals: RadarSignal[],
  maxRows: number,
): Promise<AppendResult> {
  try {
    const selected = selectTopSignals(signals, maxRows);
    const ranked = selected.map((signal, index) => signalToBriefRow(signal, index + 1));
    const rows = briefRowsToValues(ranked);

    const isEmpty = await isSheetTabEmpty(sheets, spreadsheetId, SHEET_TAB_MORNING_BRIEF);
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

    console.log(`✅ Google Sheets: zapisano ${rows.length} wierszy do "${SHEET_TAB_MORNING_BRIEF}"`);
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Nieznany błąd appendMorningBrief";
    console.error(`❌ Google Sheets: błąd appendMorningBrief:`, err);
    await appendErrorRow(sheets, spreadsheetId, message);
    return { success: false, error: message };
  }
}