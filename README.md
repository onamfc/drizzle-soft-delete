# drizzle-soft-delete

Type-safe soft-delete helpers for [Drizzle ORM](https://orm.drizzle.team). Filters, mutations, and a column convention — together in one tiny package.

[![npm](https://img.shields.io/npm/v/drizzle-soft-delete.svg)](https://www.npmjs.com/package/drizzle-soft-delete)
[![CI](https://github.com/onamfc/drizzle-soft-delete/actions/workflows/ci.yml/badge.svg)](https://github.com/onamfc/drizzle-soft-delete/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

## Why this exists

Drizzle [intentionally has no soft-delete feature](https://github.com/drizzle-team/drizzle-orm/discussions/1043) — the recommended pattern is to write `where(isNull(table.deletedAt))` everywhere. That works, until:

- Someone forgets the clause once and your "active users" report includes deleted accounts.
- You want a "show trash" toggle and have to re-derive the negation.
- You write `update().set({ deletedAt: new Date() })` in a dozen services with subtly different timestamps.
- You build the same `softDelete` / `restore` / `purge older than 30 days` helpers in every project.

This package gives you the four primitives you'd write yourself — typed against your tables, dialect-agnostic, no decorators or wrappers. Your queries stay regular Drizzle code; you just import a few helpers.

## Install

```bash
npm install drizzle-soft-delete
# or
pnpm add drizzle-soft-delete
# or
yarn add drizzle-soft-delete
```

`drizzle-orm >= 0.30` is a peer dependency. Works with the Postgres, MySQL, and SQLite drivers.

## Quick start

### 1. Add a `deletedAt` column to your table

The convention is a nullable timestamp named `deletedAt`. The library enforces this at the type level so you can't accidentally use it on a table that lacks the column.

```ts
// Postgres
import { pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});
```

```ts
// SQLite
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
});
```

```ts
// MySQL
import { int, mysqlTable, timestamp, varchar } from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
  id: int('id').primaryKey().autoincrement(),
  name: varchar('name', { length: 255 }).notNull(),
  deletedAt: timestamp('deleted_at'),
});
```

> **Tip:** add an index on `deleted_at` if your tables get large. `WHERE deleted_at IS NULL` benefits from it on every read.

### 2. Use the helpers

```ts
import { and, eq } from 'drizzle-orm';
import { hardDelete, notDeleted, onlyDeleted, restore, softDelete } from 'drizzle-soft-delete';

// Read live rows (excludes soft-deleted)
const live = await db.select().from(users).where(notDeleted(users));

// Read soft-deleted rows ("trash" view)
const trash = await db.select().from(users).where(onlyDeleted(users));

// Compose with other conditions
const liveAdmins = await db
  .select()
  .from(users)
  .where(and(eq(users.role, 'admin'), notDeleted(users)));

// Soft-delete (sets deletedAt to now)
await softDelete(db, users, eq(users.id, 1));

// Restore (clears deletedAt)
await restore(db, users, eq(users.id, 1));

// Permanent delete (escape hatch — use for purge jobs)
await hardDelete(db, users, eq(users.id, 1));
```

That's the whole API.

## API reference

### `notDeleted(input)`

Returns a SQL fragment matching rows where `deletedAt IS NULL`.

| Form | Use when |
| --- | --- |
| `notDeleted(users)` | Your table follows the `deletedAt` convention (recommended) |
| `notDeleted(posts.archivedAt)` | Your column has a different name (`archivedAt`, `removedAt`, etc.) |

Compose with `and()`, `or()`, etc. like any other Drizzle SQL helper:

```ts
const result = await db
  .select()
  .from(users)
  .where(and(notDeleted(users), eq(users.role, 'admin')));
```

### `onlyDeleted(input)`

The mirror of `notDeleted`. Returns rows where `deletedAt IS NOT NULL`.

```ts
const trash = await db.select().from(users).where(onlyDeleted(users));
```

### `softDelete(db, table, where?)`

Sets `deletedAt = NOW()` on matching rows. The `where` clause is optional but **strongly recommended** — omitting it will soft-delete every row in the table.

```ts
await softDelete(db, users, eq(users.id, 1));

// Bulk: soft-delete all expired sessions
await softDelete(db, sessions, lt(sessions.expiresAt, new Date()));
```

Returns the underlying Drizzle update builder, so you can chain `.returning()` on Postgres / SQLite if you want the affected rows back:

```ts
const [deleted] = await softDelete(db, users, eq(users.id, 1)).returning();
```

### `restore(db, table, where?)`

Sets `deletedAt = NULL`. Restored rows are visible again to `notDeleted` queries.

```ts
await restore(db, users, eq(users.id, 1));

// Restore everything deleted in the last hour
const oneHourAgo = new Date(Date.now() - 3600_000);
await restore(db, users, gt(users.deletedAt, oneHourAgo));
```

### `hardDelete(db, table, where?)`

Permanently deletes rows. Mainly useful for purge jobs that clear out long-trashed records:

```ts
// Purge records soft-deleted more than 30 days ago
const cutoff = new Date(Date.now() - 30 * 24 * 3600_000);
await hardDelete(db, users, and(onlyDeleted(users), lt(users.deletedAt, cutoff)));
```

`hardDelete` works on any table — it does **not** require a `deletedAt` column.

## Type safety

The library enforces the `deletedAt` convention at the type level. Tables without it cannot be passed to the table-form helpers:

```ts
const tags = pgTable('tags', { id: serial('id').primaryKey(), name: text('name') });

notDeleted(tags);            // ❌ Type error: missing `deletedAt`
softDelete(db, tags);        // ❌ Type error: missing `deletedAt`
restore(db, tags);           // ❌ Type error: missing `deletedAt`

hardDelete(db, tags);        // ✅ OK — hardDelete has no constraint
notDeleted(tags.someColumn); // ✅ OK — explicit column form bypasses the check
```

The constraint is structural, not nominal — any table whose columns include a `deletedAt` works, regardless of dialect.

## Recipes

### Listing rows for an admin "show deleted" toggle

```ts
function listUsers({ includeDeleted = false }: { includeDeleted?: boolean } = {}) {
  const query = db.select().from(users);
  return includeDeleted ? query : query.where(notDeleted(users));
}
```

### Counting

```ts
import { count } from 'drizzle-orm';

const [{ value }] = await db
  .select({ value: count() })
  .from(users)
  .where(notDeleted(users));
```

### Cascading soft-deletes inside a transaction

```ts
await db.transaction(async (tx) => {
  await softDelete(tx, posts, eq(posts.authorId, userId));
  await softDelete(tx, users, eq(users.id, userId));
});
```

`softDelete` accepts the transaction object the same way it accepts the database — it only needs `.update()`.

### Periodic purge job

Run on a cron / queue / cloud scheduler:

```ts
async function purgeOldTrash() {
  const cutoff = new Date(Date.now() - 30 * 24 * 3600_000);
  await hardDelete(db, users, and(onlyDeleted(users), lt(users.deletedAt, cutoff)));
  await hardDelete(db, posts, and(onlyDeleted(posts), lt(posts.deletedAt, cutoff)));
}
```

### Foreign-key consistency

Soft-deleting a parent does not cascade to children automatically. Either:

1. Soft-delete children explicitly inside a transaction (recipe above), or
2. Add a join to your queries so soft-deleted parents hide their live children from feeds:

```ts
await db
  .select()
  .from(posts)
  .innerJoin(users, eq(posts.authorId, users.id))
  .where(and(notDeleted(posts), notDeleted(users)));
```

### Comparison: with vs without this library

```ts
// Without
import { isNull } from 'drizzle-orm';
await db.select().from(users).where(isNull(users.deletedAt));
await db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, 1));
await db.update(users).set({ deletedAt: null }).where(eq(users.id, 1));

// With
import { notDeleted, restore, softDelete } from 'drizzle-soft-delete';
await db.select().from(users).where(notDeleted(users));
await softDelete(db, users, eq(users.id, 1));
await restore(db, users, eq(users.id, 1));
```

The win is that the convention is now enforced (typo-proof), the timestamp source is centralized, and adding `restore` / `purge` later is a one-import swap.

## FAQ

**Why not auto-inject the `deletedAt IS NULL` clause everywhere?**
Drizzle has no global query interceptor (by design — they prioritize predictability over magic). A wrapper that hides the clause inevitably leaks at the edges (joins, raw SQL, relational query API), so we don't try.

**Why not generate a typed `deletedAt` column for me?**
Different dialects use different types (`timestamp` / `integer`-with-mode / `datetime`). Forcing a wrapper here would couple the package to specific drivers and make the convention harder to adopt incrementally. Defining the column yourself is one line; we just enforce the name.

**Does this work with the relational query API (`db.query.users.findMany`)?**
Yes — pass `notDeleted(users)` (or `onlyDeleted(users)`) as the `where` option:

```ts
await db.query.users.findMany({ where: notDeleted(users) });
```

**What about `paranoid: true` / "I want it on every query by default"?**
That's a different design — it requires a global interceptor or generated repositories. This library is the explicit, uniform-but-opt-in alternative. If you want full automation, [drizzle-orm-helpers](https://github.com/eligundry/drizzle-orm-helpers) and similar projects layer over Drizzle differently.

## Contributing

PRs welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup and ground rules. The library is intentionally small — feature requests beyond "the four primitives" will likely be redirected to recipes in this README.

## License

[MIT](./LICENSE) © Brandon Estrella
