import type { ImpactRule } from "./models.js";

/**
 * Startowe reguły mapowania (actor + theme → assets).
 *
 * Każda reguła mapuje kombinację (actor, theme, action) na zestaw AssetImpact.
 * Mapowanie trójpoziomowe:
 *   1. exact match — actor + theme + action
 *   2. fallback — actor + theme (bez akcji)
 *   3. unmapped — oznacz jako UnmappedSignal
 *
 * Zgodnie z decyzją: LLM nie wybiera aktywów. Robi to lokalny plik reguł.
 */
export const impactRules: ImpactRule[] = [
  // ============================================================
  // Trump — cła / Chiny — eskalacja
  // ============================================================
  {
    id: "trump_tariffs_china_escalation",
    actor: "Trump",
    theme: "tariffs_china",
    action: "escalation",
    minStrength: 3,
    description:
      "Trump escalates tariff or trade-war pressure against China.",
    impacts: [
      {
        asset: "SPY",
        assetClass: "equity_index",
        expectedDirection: "down",
        confidence: 3,
        horizon: "hours",
        reason:
          "Trade-war escalation can pressure broad US risk sentiment.",
      },
      {
        asset: "QQQ",
        assetClass: "equity_index",
        expectedDirection: "down",
        confidence: 3,
        horizon: "hours",
        reason: "Growth and tech can react negatively to trade-war risk.",
      },
      {
        asset: "SMH",
        assetClass: "sector_etf",
        expectedDirection: "down",
        confidence: 4,
        horizon: "hours",
        reason:
          "Semiconductors are sensitive to US-China supply-chain risk.",
      },
      {
        asset: "VIX",
        assetClass: "volatility",
        expectedDirection: "up",
        confidence: 4,
        horizon: "hours",
        reason: "Tariff escalation can trigger risk-off positioning.",
      },
      {
        asset: "GOLD",
        assetClass: "commodity",
        expectedDirection: "mixed",
        confidence: 2,
        horizon: "hours",
        reason:
          "Safe-haven demand can conflict with USD and yields.",
      },
      {
        asset: "DXY",
        assetClass: "fx",
        expectedDirection: "mixed",
        confidence: 2,
        horizon: "hours",
        reason:
          "USD reaction can depend on rates, haven demand and trade expectations.",
      },
    ],
  },

  // ============================================================
  // Trump — cła / Chiny — deeskalacja
  // ============================================================
  {
    id: "trump_tariffs_china_deescalation",
    actor: "Trump",
    theme: "tariffs_china",
    action: "deescalation",
    minStrength: 3,
    description:
      "Trump delays, softens or pauses China tariff pressure.",
    impacts: [
      {
        asset: "SPY",
        assetClass: "equity_index",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason: "Tariff relief can support broad risk-on.",
      },
      {
        asset: "QQQ",
        assetClass: "equity_index",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason:
          "Tech can benefit from reduced trade-war pressure.",
      },
      {
        asset: "SMH",
        assetClass: "sector_etf",
        expectedDirection: "up",
        confidence: 4,
        horizon: "hours",
        reason:
          "Semiconductors can rebound on reduced China supply-chain risk.",
      },
      {
        asset: "VIX",
        assetClass: "volatility",
        expectedDirection: "down",
        confidence: 4,
        horizon: "hours",
        reason: "Reduced tariff risk can lower volatility.",
      },
    ],
  },

  // ============================================================
  // Trump — Fed / dolar
  // ============================================================
  {
    id: "trump_fed_usd_threat",
    actor: "Trump",
    theme: "fed_rates_usd",
    action: "threat",
    minStrength: 3,
    description:
      "Trump attacks Fed policy, dollar strength or rate decisions.",
    impacts: [
      {
        asset: "DXY",
        assetClass: "fx",
        expectedDirection: "mixed",
        confidence: 2,
        horizon: "hours",
        reason:
          "USD reaction depends on credibility, yields and policy expectations.",
      },
      {
        asset: "GOLD",
        assetClass: "commodity",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason: "Fed independence concerns can support gold.",
      },
      {
        asset: "US10Y",
        assetClass: "bond_yield",
        expectedDirection: "mixed",
        confidence: 2,
        horizon: "hours",
        reason:
          "Yields can react differently depending on inflation and policy interpretation.",
      },
    ],
  },

  // ============================================================
  // Trump — ropa / Iran / Bliski Wschód
  // ============================================================
  {
    id: "trump_oil_middle_east_escalation",
    actor: "Trump",
    theme: "oil_middle_east",
    action: "escalation",
    minStrength: 3,
    description:
      "Trump escalates Iran or Middle East geopolitical risk.",
    impacts: [
      {
        asset: "OIL",
        assetClass: "commodity",
        expectedDirection: "up",
        confidence: 4,
        horizon: "hours",
        reason:
          "Middle East escalation can raise oil supply-risk premium.",
      },
      {
        asset: "XLE",
        assetClass: "sector_etf",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason: "Energy equities can benefit from higher oil prices.",
      },
      {
        asset: "GOLD",
        assetClass: "commodity",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason: "Geopolitical risk can support safe-haven demand.",
      },
      {
        asset: "VIX",
        assetClass: "volatility",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason: "Geopolitical escalation can increase equity volatility.",
      },
    ],
  },

  // ============================================================
  // Musk — Dogecoin / crypto
  // ============================================================
  {
    id: "musk_dogecoin_positive",
    actor: "Musk",
    theme: "dogecoin",
    action: "confirmation",
    minStrength: 2,
    description:
      "Musk positively mentions Dogecoin, X payments or meme crypto.",
    impacts: [
      {
        asset: "DOGE",
        assetClass: "crypto",
        expectedDirection: "up",
        confidence: 3,
        horizon: "minutes",
        reason:
          "Musk-related DOGE mentions have historically triggered speculative bursts.",
      },
      {
        asset: "BTC",
        assetClass: "crypto",
        expectedDirection: "mixed",
        confidence: 1,
        horizon: "hours",
        reason:
          "DOGE-specific impulse does not reliably transfer to BTC.",
      },
      {
        asset: "TSLA",
        assetClass: "equity_index",
        expectedDirection: "mixed",
        confidence: 1,
        horizon: "hours",
        reason:
          "Crypto comments do not reliably affect Tesla equity.",
      },
    ],
  },

  // ============================================================
  // Musk — Tesla / AI / robotaxi
  // ============================================================
  {
    id: "musk_tesla_ai_positive",
    actor: "Musk",
    theme: "tesla_ev",
    action: "confirmation",
    minStrength: 3,
    description:
      "Musk makes concrete positive comments about Tesla, FSD, robotaxi or Optimus.",
    impacts: [
      {
        asset: "TSLA",
        assetClass: "sector_etf",
        expectedDirection: "up",
        confidence: 3,
        horizon: "hours",
        reason:
          "Concrete Tesla product or autonomy claims can affect TSLA sentiment.",
      },
      {
        asset: "QQQ",
        assetClass: "equity_index",
        expectedDirection: "mixed",
        confidence: 1,
        horizon: "hours",
        reason:
          "Tesla-specific news may not transfer to broad tech.",
      },
    ],
  },
];