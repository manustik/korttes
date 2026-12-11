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
   pnpm typecheck
   pnpm test
   pnpm check
   ```
4. Open a PR using the template. Describe the problem, the solution and how you tested it.
5. Link the issue if there is one.

Small PRs are easier to review and merge. If you are planning a large change, open an issue first so we can agree on the approach.

## Database changes

- Never run `drizzle-kit push`: the exclusion constraint and RLS statements live in hand-written migrations.
- Use `pnpm db:generate` and `pnpm db:migrate`.
- Add an RLS statement for every new table.
- Keep tenant isolation in mind: almost every query is scoped by `salon_id`.

## Security

Do not commit secrets, tokens or `.env` files. If you find a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

By contributing, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
