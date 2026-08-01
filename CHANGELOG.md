# Changelog — mcp-ledger-server

Rejestr błędów i poprawek. Kod odsyła tu krótkim znacznikiem, np.
`CHANGELOG.md v1.0.0 (#1)`.
Bug and fix log.

## v1.0.0 (2026-07-21) — pierwsze wydanie / initial release

Naprawione / Fixed:

1. **Pierwsze wywołanie narzędzia kończyło się `no such table: invoices`** —
   `DatabaseSync` tworzy pusty plik bazy, gdy jej nie ma, więc serwer startował,
   ale nie miał schematu. Wykryte w sesji demo. `openLedger()` sprawdza schemat
   i odbudowuje księgę, gdy go brakuje (`src/server.ts`).
   *The first tool call failed with `no such table: invoices` — `DatabaseSync`
   creates an empty file when the database is missing, so the server started
   without a schema. `openLedger()` now rebuilds the ledger when the schema is
   absent (`src/server.ts`).*

Dodane / Added:

2. **Narzędzie `verify_totals`** — zaproponowane przez samego agenta w trakcie
   sesji demo, po tym jak przepuścił błąd rachunkowy na fakturze `inv_008`.
   Kontrola liczy w całkowitych groszach, żeby uniknąć błędów
   zmiennoprzecinkowych; na VAT pozycji dopuszcza 1 grosz różnicy zaokrąglenia
   (`src/verify.ts`). Wynik agenta wzrósł z 9/10 do 10/10.
   *`verify_totals` was proposed by the agent itself during the demo session,
   after it had passed an arithmetic error on invoice `inv_008`. The check works
   in integer grosze and allows a one-grosz rounding difference per line
   (`src/verify.ts`). The agent's score went from 9/10 to 10/10.*

3. **CLI `scripts/verify-totals.ts`** — ta sama logika poza serwerem, do użycia
   gdy działająca instancja została uruchomiona przed dodaniem narzędzia.
   *The same logic outside the server, for when a running instance predates the
   tool.*

Uwagi / Notes:

4. **Harness buduje świeżą księgę przed każdym przebiegiem** — testy mają być
   deterministyczne, więc stan z poprzedniego uruchomienia nie może na nie
   wpływać (`test/harness.ts`).
   *The harness rebuilds the ledger before each run so tests stay deterministic.*
