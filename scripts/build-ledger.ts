/**
 * Budowa księgi (SQLite) z korpusu 60 faktur — wspólne dane z agent-team-n8n.
 *
 * Model danych odzwierciedla system księgowy:
 * - invoices: kolejka przychodzących dokumentów (booked=0) — agent księguje po kolei,
 * - decisions: dziennik decyzji (audyt: kto/kiedy/dlaczego),
 * - registry: mock rejestru podatników VAT (biała lista jak w poprzednich projektach).
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_A = "D:/Claude/agent-team-n8n/data/answer_key.json";
const LOCAL = join(ROOT, "data", "answer_key.json");

mkdirSync(join(ROOT, "data"), { recursive: true });
if (existsSync(SRC_A)) copyFileSync(SRC_A, LOCAL); // świeża kopia u autora; klon używa zawersjonowanej

type Item = { description: string; quantity: number; vat_rate: number; net: number; vat: number; gross: number };
type Entry = {
  id: string;
  expected_anomaly: string | null;
  truth: Record<string, unknown> & { items: Item[] };
};

const key: Entry[] = JSON.parse(readFileSync(LOCAL, "utf-8"));

const db = new DatabaseSync(join(ROOT, "data", "ledger.db"));
db.exec(`
  DROP TABLE IF EXISTS decisions; -- dziecko przed rodzicem (FK do invoices)
  DROP TABLE IF EXISTS invoices;
  DROP TABLE IF EXISTS registry;
  CREATE TABLE invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT NOT NULL,
    issue_date TEXT, due_date TEXT,
    seller_name TEXT, seller_nip TEXT,
    buyer_name TEXT, buyer_nip TEXT,
    total_net REAL, total_vat REAL, total_gross REAL,
    items_json TEXT NOT NULL,
    booked INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE decisions (
    invoice_id TEXT PRIMARY KEY REFERENCES invoices(id),
    decision TEXT NOT NULL CHECK (decision IN ('auto', 'eskalacja')),
    reason TEXT NOT NULL,
    decided_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE registry (nip TEXT PRIMARY KEY, status TEXT NOT NULL);
`);

const ins = db.prepare(`INSERT INTO invoices
  (id, invoice_number, issue_date, due_date, seller_name, seller_nip, buyer_name, buyer_nip,
   total_net, total_vat, total_gross, items_json)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
for (const e of key) {
  const t = e.truth;
  const s = (k: string) => String(t[k]);
  const n = (k: string) => Number(t[k]);
  ins.run(e.id, s("invoice_number"), s("issue_date"), s("due_date"), s("seller_name"),
    s("seller_nip"), s("buyer_name"), s("buyer_nip"), n("total_net"), n("total_vat"),
    n("total_gross"), JSON.stringify(e.truth.items));
}
db.prepare("INSERT INTO registry VALUES (?, ?)").run("1181934533", "Niezarejestrowany");

console.log(`Księga: ${key.length} faktur w kolejce, rejestr: 1 niepodatnik -> data/ledger.db`);
