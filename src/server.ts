/**
 * EN: MCP server exposing the accounting ledger as tools over stdio: queue
 * preview, invoice detail, duplicate check, vendor history, VAT registry,
 * totals verification and decision posting with an audit journal.
 * PL: Serwer MCP wystawiajacy ksiege jako narzedzia po stdio: podglad kolejki,
 * dane faktury, kontrola duplikatow, historia kontrahenta, rejestr VAT,
 * kontrola sum i ksiegowanie decyzji z dziennikiem audytowym.
 *
 * Usage / Uruchomienie: npx tsx src/server.ts
 * Details on fixes / Szczegoly poprawek: CHANGELOG.md
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { DatabaseSync } from "node:sqlite";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyTotals, type Item, type Totals } from "./verify.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * EN: Opens the ledger database and rebuilds it when the schema is missing,
 * so the first tool call cannot fail on an empty file.
 * PL: Otwiera baze ksiegi i odbudowuje ja, gdy brakuje schematu, zeby
 * pierwsze wywolanie narzedzia nie trafilo na pusty plik.
 * CHANGELOG.md v1.0.0 (#1)
 */
function openLedger(): DatabaseSync {
  const path = join(ROOT, "data", "ledger.db");
  let d = new DatabaseSync(path);
  const has = (d.prepare(
    "SELECT COUNT(*) c FROM sqlite_master WHERE type = 'table' AND name = 'invoices'",
  ).get() as { c: number }).c > 0;
  if (!has) {
    d.close();
    execSync("npx tsx scripts/build-ledger.ts", { cwd: ROOT, stdio: "pipe" });
    d = new DatabaseSync(path);
    console.error("Ksiega byla pusta - zasilono automatycznie z data/answer_key.json");
  }
  return d;
}
const db = openLedger();

const digits = (s: string) => String(s ?? "").replace(/\D/g, "");
const numberFormat = (s: string) => String(s ?? "").replace(/\d/g, "#");
const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] });

const server = new McpServer({ name: "ledger", version: "1.0.0" });

server.registerTool("queue_pending", {
  title: "Kolejka dokumentów",
  description: "Lista niezaksięgowanych faktur czekających na decyzję (id + numer + kontrahent).",
  inputSchema: { limit: z.number().int().min(1).max(100).default(20) },
}, async ({ limit }) => {
  const rows = db.prepare(
    "SELECT id, invoice_number, seller_name, total_gross FROM invoices WHERE booked = 0 ORDER BY id LIMIT ?",
  ).all(limit);
  return json({ pending: rows, remaining: (db.prepare("SELECT COUNT(*) c FROM invoices WHERE booked = 0").get() as { c: number }).c });
});

server.registerTool("invoice_get", {
  title: "Dane faktury",
  description: "Pełne dane faktury z kolejki: nagłówek, strony, pozycje, sumy.",
  inputSchema: { id: z.string() },
}, async ({ id }) => {
  const row = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!row) return json({ error: `Brak faktury '${id}' w kolejce` });
  return json({ ...row, items: JSON.parse(String(row.items_json)), items_json: undefined });
});

server.registerTool("ledger_check", {
  title: "Kontrola duplikatu",
  description: "Czy numer faktury został już wcześniej ZAKSIĘGOWANY (kontrola duplikatów).",
  inputSchema: { invoice_number: z.string() },
}, async ({ invoice_number }) => {
  const hits = db.prepare(
    "SELECT id FROM invoices WHERE invoice_number = ? AND booked = 1",
  ).all(invoice_number) as { id: string }[];
  return json({ invoice_number, already_booked: hits.length > 0, booked_as: hits.map((h) => h.id) });
});

server.registerTool("contractor_history", {
  title: "Historia kontrahenta",
  description: "Historia kontrahenta (po NIP) z zaksięgowanych faktur: dominujący format numeru, liczba dokumentów, typowe kwoty i granica odstająca.",
  inputSchema: { nip: z.string() },
}, async ({ nip }) => {
  const rows = db.prepare(
    "SELECT invoice_number, total_gross FROM invoices WHERE seller_nip = ? AND booked = 1",
  ).all(digits(nip)) as { invoice_number: string; total_gross: number }[];
  const formats = new Map<string, number>();
  for (const r of rows) formats.set(numberFormat(r.invoice_number), (formats.get(numberFormat(r.invoice_number)) ?? 0) + 1);
  const dominant = [...formats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const all = (db.prepare("SELECT total_gross FROM invoices WHERE booked = 1").all() as { total_gross: number }[])
    .map((r) => r.total_gross).sort((a, b) => a - b);
  let outlierBound: number | null = null;
  if (all.length >= 8) {
    const q = (p: number) => all[Math.min(all.length - 1, Math.floor(p * all.length))];
    outlierBound = Math.round((q(0.75) + 10 * (q(0.75) - q(0.25))) * 100) / 100;
  }
  return json({ nip: digits(nip), booked_count: rows.length, dominant_number_format: dominant, gross_outlier_bound: outlierBound });
});

server.registerTool("vat_registry", {
  title: "Rejestr VAT",
  description: "Status kontrahenta w rejestrze podatników VAT (mock białej listy) + kontrola sumy kontrolnej NIP.",
  inputSchema: { nip: z.string() },
}, async ({ nip }) => {
  const d = digits(nip);
  const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const checksumOk = d.length === 10 &&
    weights.reduce((a, w, i) => a + w * Number(d[i]), 0) % 11 === Number(d[9]);
  const hit = db.prepare("SELECT status FROM registry WHERE nip = ?").get(d) as { status: string } | undefined;
  return json({ nip: d, checksum_ok: checksumOk, vat_status: hit?.status ?? (checksumOk ? "Czynny" : "n/d"), source: "offline-mock" });
});

server.registerTool("verify_totals", {
  title: "Kontrola arytmetyki",
  description: "Deterministyczna kontrola rachunkowa faktury: pozycje (ilość×cena, VAT wg stawki, netto+VAT=brutto) oraz zgodność sum pozycji z nagłówkiem. Dodane po sesji demo, w której agent liczący 'w głowie' pomylił się o 90 zł — arytmetykę ma liczyć narzędzie, nie model.",
  inputSchema: { id: z.string() },
}, async ({ id }) => {
  const row = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as
    (Totals & { items_json: string }) | undefined;
  if (!row) return json({ error: `Brak faktury '${id}'` });
  return json({ id, ...verifyTotals(row, JSON.parse(row.items_json) as Item[]) });
});

server.registerTool("book_invoice", {
  title: "Zaksięgowanie decyzji",
  description: "Zapisuje decyzję (auto = zaksięgowana / eskalacja = do przeglądu człowieka) z uzasadnieniem do dziennika audytowego i zdejmuje fakturę z kolejki.",
  inputSchema: {
    id: z.string(),
    decision: z.enum(["auto", "eskalacja"]),
    reason: z.string().min(3),
  },
}, async ({ id, decision, reason }) => {
  const row = db.prepare("SELECT booked FROM invoices WHERE id = ?").get(id) as { booked: number } | undefined;
  if (!row) return json({ error: `Brak faktury '${id}'` });
  if (row.booked) return json({ error: `Faktura '${id}' jest już zaksięgowana` });
  db.prepare("INSERT INTO decisions (invoice_id, decision, reason) VALUES (?, ?, ?)").run(id, decision, reason);
  db.prepare("UPDATE invoices SET booked = 1 WHERE id = ?").run(id);
  return json({ ok: true, id, decision, reason });
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Serwer MCP 'ledger' nasluchuje na stdio (7 narzedzi)");
