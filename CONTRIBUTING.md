# Contributing to Korttes

Thanks for wanting to make Korttes better. This guide covers the basics so your contribution can land smoothly.

## Code of Conduct

By participating, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Be kind, assume good intent and keep discussions about the code.

## Ways to contribute

- Report bugs with the [bug report template](https://github.com/manustik/korttes/issues/new?template=bug_report.yml)
- Suggest features with the [feature request template](https://github.com/manustik/korttes/issues/new?template=feature_request.yml)
- Improve documentation, translations or accessibility
- Fix a [`good first issue`](https://github.com/manustik/korttes/labels/good%20first%20issue)
- Share the project with a salon owner

## Development setup

Follow the [Quick start](README.md#quick-start) in the README. In short:

```bash
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm dev
```

You will need a Supabase project and the environment variables described in the README.

## Project structure

```
apps/api        Hono API
apps/web        React SPA
packages/db     Drizzle schema, migrations and seeds
packages/shared Zod schemas, env and availability logic
```

## Commit convention

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(scope): add something
fix(scope): correct something
docs: update README
chore: tooling or maintenance
```

Keep commits focused. If a change touches both web and API, explain why in the PR.

## Pull requests

1. Fork the repo and create a branch from `main`.
2. Make your change and add tests when it makes sense.
3. Run the checks:

   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   ```

   `pnpm check` auto-fixes lint and formatting issues.

4. Open a PR using the template. Describe the problem, the solution and how you tested it.
5. Link the issue if there is one.

Small PRs are easier to review and merge. If you are planning a large change, open an issue first so we can agree on the approach.

CI runs on every pull request and must be green before merging:

- **Lint and format** (`pnpm lint`, read-only Biome check)
- **Typecheck, tests and build** (`pnpm typecheck`, `pnpm test`, `pnpm build`)
- **Integration tests (PostgreSQL)** (migrations + API suite against a real Postgres 17 database)
- **Docker images** (API and web Dockerfiles)
- **Security** (CodeQL analysis and dependency review on PRs)

## Integration tests

The API integration suite is skipped by default unless `FREEMIUM_TEST_DATABASE_URL` points to a local database whose name ends in `_test`. The quickest way to run it is with Docker:

```bash
docker run --rm -d --name korttes-test-db -p 5432:5432 \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=korttes_test \
  postgres:17-alpine

DIRECT_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/korttes_test \
  pnpm exec drizzle-kit migrate --config packages/db/drizzle.config.ts

FREEMIUM_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/korttes_test \
  pnpm test:integration
```

CI runs this automatically on every pull request.

## Database changes

- Never run `drizzle-kit push`: the exclusion constraint and RLS statements live in hand-written migrations.
- Use `pnpm db:generate` and `pnpm db:migrate`.
- Add an RLS statement for every new table.
- Keep tenant isolation in mind: almost every query is scoped by `salon_id`.

## Security

Do not commit secrets, tokens or `.env` files. If you find a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
