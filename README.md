# Rounds

A local-first boxing calendar and prepaid training ledger. Payments are personal records in PLN. Rounds never initiates bank transfers. IndexedDB stores the history on this device. Clearing site data may delete it. Export JSON backups regularly and verify the balance and reserve before restoring.

## Development

Use Node.js 24 and pnpm 11. Run `pnpm install --frozen-lockfile` and `pnpm dev`. For offline testing, run `pnpm build` and `pnpm preview`. The first load requires a connection.

## Code quality

The project uses Biome for linting, formatting and import organization. Open the project root in Zed to use the local formatter on save. Keep implementation, test descriptions and comments in English. Russian app copy lives in `src/locales/ru`. Independent browser and component expectations live in `src/test/ru.json`.

- `pnpm format` formats files.
- `pnpm fix` formats, organizes imports and applies safe automatic fixes.
- `pnpm lint` checks lint rules and source language.
- `pnpm check` checks formatting, imports, lint rules, source language, types and unit tests with ledger coverage.
- `pnpm build` checks source quality and types before creating the production build.

## Browser verification

Run `pnpm build`, then `pnpm exec playwright install webkit chromium` and `pnpm e2e`. See `test-results/` for screenshots and [regression mapping](docs/regression.md) for prototype coverage.

## Deployment

Deploy only the contents of `dist/` at the root of a dedicated HTTPS origin. Keep the same production URL for updates. Never upload personal backups. See the [device checklist](docs/iphone-check.md).
