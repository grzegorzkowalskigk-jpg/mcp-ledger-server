# Plan — Projekt B: serwer MCP „księga jako narzędzia" → Case #15

**Cel:** pokazać spinanie systemów w ekosystemie agentowym przez **Model Context
Protocol** — serwer MCP wystawiający księgę faktur jako narzędzia, z których
korzysta dowolny agent (demo: Claude Code wykonuje zadanie księgowe przez MCP).
Bezpośrednio pod wymaganie Roche: „leverage evolving corporate AI frameworks and
agentic ecosystems to stitch systems together seamlessly" (+ oferta Procurement
wymienia MCP z nazwy).

**Zasady:** zero kosztów chmury (stdio + lokalny SQLite), metodologia klucza
odpowiedzi, README ludzkim językiem, publikacja i push strony za zgodą.

**Stack:** TypeScript + `@modelcontextprotocol/sdk` (transport stdio), SQLite
(księga zbudowana z korpusu 60 faktur — wspólne dane z agent-team-n8n).

## Fazy

0. **Szkielet** — npm init, SDK MCP, serwer stdio „hello tool"; smoke: MCP
   inspector / klient skryptowy widzi narzędzia. *(checkpoint: lista narzędzi)*
1. **Księga + narzędzia** — SQLite z korpusu; narzędzia:
   - `invoice_get(id)` — pełne dane faktury,
   - `ledger_check(number)` — czy numer już zaksięgowany (duplikaty),
   - `contractor_history(nip)` — dominujący format numeru, statystyki kwot,
   - `vat_registry(nip)` — status podatnika (mock białej listy jak w poprzednich),
   - `book_invoice(id, decision, reason)` — zapis decyzji do księgi (audyt trail).
2. **Testy narzędzi** — skryptowy klient MCP (harness): wywołuje każde narzędzie,
   asercje wg klucza odpowiedzi (duplikaty/formaty/rejestr muszą się zgadzać).
3. **Demo z Claude Code** — `.mcp.json` w repo; scenariusz: „przetwórz 10 faktur
   przez narzędzia MCP i zaksięguj decyzje"; wynik mierzalny: decyzje w księdze
   vs klucz odpowiedzi (ile auto/eskalacji zgodnych). Artefakt: zapis sesji.
4. **Artefakty** — render terminalowy testów, zrzut sesji Claude Code z wywołaniami
   narzędzi, diagram: agent ↔ MCP ↔ księga/rejestr.
5. **README** — czym jest MCP po ludzku („USB do narzędzi dla agentów"), czemu
   standard > integracje szyte na miarę; uruchomienie 3 komendy.
6. **Case #15 na stronie** — karta + study + galeria + EN + sitemap (36 URL-i).
7. **Publikacja** — repo publiczne za zgodą; push strony za zgodą.

**Checkpointy:** po fazie 0 (lista narzędzi), po fazie 3 (wynik demo), przed 7.
**Szacunek:** fazy 0–2 jedna sesja; 3–7 jedna sesja.
