/**
 * EN: Deterministic invoice arithmetic check, shared by the MCP tool and the
 * CLI. Works in integer grosze to avoid floating-point drift.
 * PL: Deterministyczna kontrola rachunkowa faktury, wspolna dla narzedzia MCP
 * i CLI. Liczy w calkowitych groszach, zeby uniknac bledow zmiennoprzecinkowych.
 */
export type Item = {
  description: string;
  quantity: number;
  unit_price_net: number;
  vat_rate: number;
  net: number;
  vat: number;
  gross: number;
};

export type Totals = { total_net: number; total_vat: number; total_gross: number };

const cents = (v: number) => Math.round(v * 100);
const zl = (c: number) => (c / 100).toFixed(2);

/**
 * EN: Checks invoice totals against its line items; returns the mismatches.
 * PL: Sprawdza sumy faktury wobec jej pozycji; zwraca niezgodnosci.
 */
export function verifyTotals(t: Totals, items: Item[]) {
  const issues: string[] = [];
  items.forEach((it, i) => {
    const p = `poz. ${i + 1} (${it.description})`;
    if (cents(it.quantity * it.unit_price_net) !== cents(it.net))
      issues.push(`${p}: ilość×cena = ${zl(cents(it.quantity * it.unit_price_net))} ≠ netto ${zl(cents(it.net))}`);
    if (Math.abs(cents(it.net * it.vat_rate) - cents(it.vat)) > 1)
      issues.push(`${p}: VAT ${zl(cents(it.vat))} ≠ netto×stawka = ${zl(cents(it.net * it.vat_rate))}`);
    if (cents(it.net) + cents(it.vat) !== cents(it.gross))
      issues.push(`${p}: netto+VAT = ${zl(cents(it.net) + cents(it.vat))} ≠ brutto ${zl(cents(it.gross))}`);
  });
  const sum = (k: "net" | "vat" | "gross") => items.reduce((a, it) => a + cents(it[k]), 0);
  if (sum("net") !== cents(t.total_net))
    issues.push(`suma netto pozycji ${zl(sum("net"))} ≠ total_net ${zl(cents(t.total_net))}`);
  if (sum("vat") !== cents(t.total_vat))
    issues.push(`suma VAT pozycji ${zl(sum("vat"))} ≠ total_vat ${zl(cents(t.total_vat))}`);
  if (sum("gross") !== cents(t.total_gross))
    issues.push(`suma brutto pozycji ${zl(sum("gross"))} ≠ total_gross ${zl(cents(t.total_gross))}`);
  if (cents(t.total_net) + cents(t.total_vat) !== cents(t.total_gross))
    issues.push(`total_net+total_vat = ${zl(cents(t.total_net) + cents(t.total_vat))} ≠ total_gross ${zl(cents(t.total_gross))}`);
  return { arithmetic_ok: issues.length === 0, issues };
}
