# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] — 2026-04-26

Initial public release.

### Added
- `notDeleted(table | column)` — SQL fragment for `deletedAt IS NULL`. Accepts either a table that follows the convention or a specific column for non-conventional names.
- `onlyDeleted(table | column)` — mirror of `notDeleted`, returns `deletedAt IS NOT NULL`.
- `softDelete(db, table, where?)` — sets `deletedAt = NOW()`. Type-constrained to tables with a `deletedAt` column.
- `restore(db, table, where?)` — clears `deletedAt`. Type-constrained to tables with a `deletedAt` column.
- `hardDelete(db, table, where?)` — permanent delete with no column constraint, useful for purge jobs.
- Type-level enforcement: passing a table without a `deletedAt` column to the table-form helpers is a compile error.
- Drizzle dialect-agnostic — verified against Postgres, MySQL, and SQLite.
- Integration test suite running against in-memory SQLite via `better-sqlite3`.

[Unreleased]: https://github.com/onamfc/drizzle-soft-delete/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/onamfc/drizzle-soft-delete/releases/tag/v0.1.0
