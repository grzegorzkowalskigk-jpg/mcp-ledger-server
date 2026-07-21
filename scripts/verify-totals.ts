/**
 * CLI dla verify_totals — ta sama logika co narzędzie MCP (src/verify.ts),
 * do użycia gdy działająca instancja serwera nie wystawia jeszcze narzędzia
 * (np. została uruchomiona przed jego dodaniem).
 *
 *   npx tsx scripts/verify-totals.ts inv_011 inv_012 ...
 */
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyTotals, type Item, type Totals } from "../src/verify.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(join(ROOT, "data", "ledger.db"), { readOnly: true });

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("Użycie: tsx scripts/verify-totals.ts <id faktury>...");
  process.exit(1);
}
const out = ids.map((id) => {
  const row = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as
    (Totals & { items_json: string }) | undefined;
  if (!row) return { id, error: "brak faktury" };
  return { id, ...verifyTotals(row, JSON.parse(row.items_json) as Item[]) };
});
console.log(JSON.stringify(out, null, 1));
