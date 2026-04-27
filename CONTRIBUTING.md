# Contributing

Thanks for your interest. This is a small library by design — please read this guide before opening a PR so we can keep the scope tight.

## What's in scope

- Bug fixes to the four primitives (`notDeleted`, `onlyDeleted`, `softDelete`, `restore`, `hardDelete`).
- Type-safety improvements that catch real misuse without breaking valid code.
- Documentation, recipes, FAQ entries.
- Test coverage for additional dialects or edge cases.

## What's out of scope

- Auto-injecting `deletedAt IS NULL` into every query (Drizzle has no global hook by design — see the FAQ in the README).
- Decorators, code generation, or schema-rewriting.
- Cascading soft-delete via foreign-key relationships (write the cascade explicitly inside a transaction — there's a recipe in the README).
- A repository / Active Record wrapper. If you want that style, this isn't the right library.

If you're not sure whether something is in scope, **open an issue first** before writing the PR.

## Development setup

```bash
git clone https://github.com/onamfc/drizzle-soft-delete.git
cd drizzle-soft-delete
pnpm install
```

### Common tasks

```bash
pnpm test          # run the test suite
pnpm test:watch    # watch mode
pnpm typecheck     # tsc --noEmit
pnpm build         # emit dist/
```

### Test stack

Tests run against in-memory SQLite via `better-sqlite3` and `drizzle-orm/better-sqlite3`. The soft-delete mechanic is identical across dialects, so SQLite is sufficient — but if you change dialect-specific behavior, please add a Postgres or MySQL test.

## Pull request guidelines

1. **One concern per PR.** Easier to review, easier to revert.
2. **Add a test** for any behavior change. The test suite is the source of truth.
3. **Update the README** if you're adding a public API or changing a signature.
4. **Add a `[Unreleased]` entry to `CHANGELOG.md`.** Use the Keep-a-Changelog category that fits (`Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`).
5. **No trailing whitespace, no console.logs, no commented-out code.**

## Releasing

Maintainers only. The flow is:

1. Move `[Unreleased]` entries into a new dated version section in `CHANGELOG.md`.
2. Bump `package.json` version.
3. Commit `chore(release): vX.Y.Z`.
4. Tag `vX.Y.Z` and push.
5. `pnpm publish --access public`.
6. Draft a GitHub release from the tag with the changelog entries pasted in.

## Code of conduct

Be kind. Disagree about the code, not the person. Anything that would get you a warning at a normal workplace will get you a warning here.
