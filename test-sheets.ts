import { env } from "./src/config/env.js";
import { initSheetsClient, getOrCreateSpreadsheet } from "./src/sheets/index.js";

console.log("=== Env check ===");
console.log("GOOGLE_SERVICE_ACCOUNT_EMAIL:", env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
console.log("GOOGLE_SHEETS_SPREADSHEET_ID:", env.GOOGLE_SHEETS_SPREADSHEET_ID);
console.log("GOOGLE_PRIVATE_KEY length:", env.GOOGLE_PRIVATE_KEY?.length);
console.log("GOOGLE_PRIVATE_KEY starts with:", env.GOOGLE_PRIVATE_KEY?.substring(0, 40));
console.log("GOOGLE_PRIVATE_KEY includes \\\\n:", env.GOOGLE_PRIVATE_KEY?.includes("\\n"));
console.log("GOOGLE_PRIVATE_KEY includes newline:", env.GOOGLE_PRIVATE_KEY?.includes("\n"));

console.log("\n=== initSheetsClient ===");
const sheets = initSheetsClient();
console.log("sheets client:", sheets ? "✓ created" : "✗ null");

if (sheets) {
  console.log("\n=== getOrCreateSpreadsheet ===");
  const spreadsheetId = await getOrCreateSpreadsheet(sheets);
  console.log("spreadsheetId:", spreadsheetId ?? "✗ null");
}