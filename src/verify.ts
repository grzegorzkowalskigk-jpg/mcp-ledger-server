/**
 * Deterministyczna kontrola rachunkowa faktury — wspólna dla narzędzia MCP
 * `verify_totals` i skryptu CLI. Liczy w groszach (całkowite), żeby uniknąć
 * błędów zmiennoprzecinkowych; na VAT pozycji dopuszcza 1 grosz różnicy
 * zaokrąglenia.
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
