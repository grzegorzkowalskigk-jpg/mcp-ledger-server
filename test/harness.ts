/**
 * EN: Test harness: a scripted MCP client connects over stdio and asserts every
 * tool against the answer key. One wrong result fails the whole run.
 * PL: Harness testowy: skryptowy klient MCP laczy sie po stdio i sprawdza kazde
 * narzedzie wobec klucza odpowiedzi. Jeden bledny wynik oblewa caly przebieg.
 *
 * Usage / Uruchomienie: npm test
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// świeża księga na każdy przebieg — testy są deterministyczne
execSync("npx tsx scripts/build-ledger.ts", { cwd: ROOT, stdio: "pipe" });

const client = new Client({ name: "harness", version: "1.0.0" });
await client.connect(new StdioClientTransport({
  command: process.execPath.includes("node") ? "npx" : "npx",
  args: ["tsx", "src/server.ts"],
  cwd: ROOT,
}));

let passed = 0;
let failed = 0;
const check = (name: string, cond: boolean, detail = "") => {
  if (cond) { passed++; console.log(`  OK  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}  ${detail}`); }
};
const call = async (name: string, args: Record<string, unknown>) => {
  const res = await client.callTool({ name, arguments: args });
  const content = res.content as { type: string; text: string }[];
  return JSON.parse(content[0].text);
};

// 1. narzędzia widoczne
const tools = await client.listTools();
check("tools/list: 7 narzedzi", tools.tools.length === 7, `jest ${tools.tools.length}`);

// 2. kolejka i dane faktury
const q = await call("queue_pending", { limit: 5 });
check("queue_pending: 60 oczekujacych", q.remaining === 60, `jest ${q.remaining}`);
const inv1 = await call("invoice_get", { id: "inv_001" });
check("invoice_get: numer inv_001", inv1.invoice_number === "FV/2026/06/0001", inv1.invoice_number);
check("invoice_get: pozycje sparsowane", Array.isArray(inv1.items) && inv1.items.length > 0);

// 3. rejestr VAT + suma kontrolna (klucz: inv_043 = bad_nip, inv_035/050 = vat_inactive)
const bad = await call("invoice_get", { id: "inv_043" });
const badReg = await call("vat_registry", { nip: bad.seller_nip });
check("vat_registry: bledna suma kontrolna (bad_nip)", badReg.checksum_ok === false);
const ghost = await call("vat_registry", { nip: "1181934533" });
check("vat_registry: niepodatnik z mocka", ghost.vat_status === "Niezarejestrowany" && ghost.checksum_ok === true);
const cleanReg = await call("vat_registry", { nip: inv1.seller_nip });
check("vat_registry: czysty kontrahent Czynny", cleanReg.checksum_ok === true && cleanReg.vat_status === "Czynny");

// 4. księgowanie + duplikat (klucz: inv_031 kopiuje numer inv_004)
const dupBefore = await call("ledger_check", { invoice_number: "FV/2026/01/0004" });
check("ledger_check: przed zaksiegowaniem brak duplikatu", dupBefore.already_booked === false);
const booked = await call("book_invoice", { id: "inv_004", decision: "auto", reason: "test: czysta faktura" });
check("book_invoice: zapis decyzji", booked.ok === true);
const dupAfter = await call("ledger_check", { invoice_number: "FV/2026/01/0004" });
check("ledger_check: duplikat po zaksiegowaniu", dupAfter.already_booked === true && dupAfter.booked_as.includes("inv_004"));
const double = await call("book_invoice", { id: "inv_004", decision: "auto", reason: "test: podwojne" });
check("book_invoice: blokada podwojnego ksiegowania", typeof double.error === "string");

// 5. historia kontrahenta (format numeru po zaksiegowaniu)
const hist = await call("contractor_history", { nip: String(inv1.seller_nip) });
check("contractor_history: przed ksiegowaniem pusta", hist.booked_count === 0);
await call("book_invoice", { id: "inv_001", decision: "auto", reason: "test: historia" });
const hist2 = await call("contractor_history", { nip: String(inv1.seller_nip) });
check("contractor_history: dominujacy format", hist2.dominant_number_format === "FV/####/##/####", hist2.dominant_number_format);

// 6. arytmetyka deterministyczna (klucz: inv_002 i inv_008 = arithmetic, inv_001 czysta)
const a2 = await call("verify_totals", { id: "inv_002" });
check("verify_totals: inv_002 wykryta (10 zl)", a2.arithmetic_ok === false && a2.issues.length > 0);
const a8 = await call("verify_totals", { id: "inv_008" });
check("verify_totals: inv_008 wykryta (90 zl — blad agenta z demo)", a8.arithmetic_ok === false);
const a1 = await call("verify_totals", { id: "inv_001" });
check("verify_totals: inv_001 czysta bez alarmu", a1.arithmetic_ok === true, JSON.stringify(a1.issues));

console.log(`\nWynik: ${passed} OK, ${failed} FAIL`);
await client.close();
process.exit(failed ? 1 : 0);
