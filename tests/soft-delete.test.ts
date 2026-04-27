import Database from 'better-sqlite3';
import { and, eq, lt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { hardDelete, notDeleted, onlyDeleted, restore, softDelete } from '../src/index.js';

const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  role: text('role').notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
});

const posts = sqliteTable('posts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  archivedAt: integer('archived_at', { mode: 'timestamp' }),
});

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<{ users: typeof users; posts: typeof posts }>>;

beforeEach(() => {
  sqlite = new Database(':memory:');
  db = drizzle(sqlite, { schema: { users, posts } });
  sqlite.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      deleted_at INTEGER
    );
    CREATE TABLE posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      archived_at INTEGER
    );
  `);
});

afterEach(() => {
  sqlite.close();
});

describe('notDeleted', () => {
  it('excludes soft-deleted rows when given a table', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'user' },
      { name: 'Carol', role: 'user', deletedAt: new Date() },
    ]);

    const live = await db.select().from(users).where(notDeleted(users));

    expect(live.map((u) => u.name).sort()).toEqual(['Alice', 'Bob']);
  });

  it('accepts a column for tables with non-conventional names', async () => {
    await db.insert(posts).values([
      { title: 'Hello' },
      { title: 'Old', archivedAt: new Date() },
    ]);

    const live = await db.select().from(posts).where(notDeleted(posts.archivedAt));

    expect(live.map((p) => p.title)).toEqual(['Hello']);
  });

  it('composes with other where clauses', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'admin', deletedAt: new Date() },
      { name: 'Carol', role: 'user' },
    ]);

    const liveAdmins = await db
      .select()
      .from(users)
      .where(and(eq(users.role, 'admin'), notDeleted(users)));

    expect(liveAdmins.map((u) => u.name)).toEqual(['Alice']);
  });
});

describe('onlyDeleted', () => {
  it('returns only soft-deleted rows when given a table', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'user', deletedAt: new Date() },
    ]);

    const trash = await db.select().from(users).where(onlyDeleted(users));

    expect(trash.map((u) => u.name)).toEqual(['Bob']);
  });

  it('accepts a column for tables with non-conventional names', async () => {
    await db.insert(posts).values([
      { title: 'Hello' },
      { title: 'Old', archivedAt: new Date() },
    ]);

    const archived = await db.select().from(posts).where(onlyDeleted(posts.archivedAt));

    expect(archived.map((p) => p.title)).toEqual(['Old']);
  });
});

describe('softDelete', () => {
  it('sets deletedAt on matching rows', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'user' },
    ]);

    await softDelete(db, users, eq(users.name, 'Alice'));

    const all = await db.select().from(users);
    const alice = all.find((u) => u.name === 'Alice')!;
    const bob = all.find((u) => u.name === 'Bob')!;

    expect(alice.deletedAt).toBeInstanceOf(Date);
    expect(bob.deletedAt).toBeNull();
  });

  it('updates deletedAt to a recent timestamp', async () => {
    const before = new Date();
    await db.insert(users).values({ name: 'Alice', role: 'admin' });

    await softDelete(db, users, eq(users.name, 'Alice'));
    const after = new Date();

    const [alice] = await db.select().from(users);
    expect(alice!.deletedAt).toBeInstanceOf(Date);
    expect(alice!.deletedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
    expect(alice!.deletedAt!.getTime()).toBeLessThanOrEqual(after.getTime() + 1000);
  });

  it('soft-deletes all rows when no where clause is given', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'user' },
    ]);

    await softDelete(db, users);

    const live = await db.select().from(users).where(notDeleted(users));
    expect(live).toHaveLength(0);
  });

  it('is idempotent — re-soft-deleting a deleted row updates the timestamp', async () => {
    await db.insert(users).values({ name: 'Alice', role: 'admin' });

    await softDelete(db, users, eq(users.name, 'Alice'));
    const [first] = await db.select().from(users);

    await new Promise((r) => setTimeout(r, 1100));

    await softDelete(db, users, eq(users.name, 'Alice'));
    const [second] = await db.select().from(users);

    expect(second!.deletedAt!.getTime()).toBeGreaterThan(first!.deletedAt!.getTime());
  });
});

describe('restore', () => {
  it('clears deletedAt on matching rows', async () => {
    await db.insert(users).values({ name: 'Alice', role: 'admin', deletedAt: new Date() });

    await restore(db, users, eq(users.name, 'Alice'));

    const [alice] = await db.select().from(users);
    expect(alice!.deletedAt).toBeNull();
  });

  it('makes restored rows visible again to notDeleted queries', async () => {
    await db.insert(users).values({ name: 'Alice', role: 'admin', deletedAt: new Date() });

    const beforeLive = await db.select().from(users).where(notDeleted(users));
    expect(beforeLive).toHaveLength(0);

    await restore(db, users, eq(users.name, 'Alice'));

    const afterLive = await db.select().from(users).where(notDeleted(users));
    expect(afterLive).toHaveLength(1);
  });
});

describe('hardDelete', () => {
  it('permanently removes rows from the table', async () => {
    await db.insert(users).values([
      { name: 'Alice', role: 'admin' },
      { name: 'Bob', role: 'user' },
    ]);

    await hardDelete(db, users, eq(users.name, 'Alice'));

    const all = await db.select().from(users);
    expect(all.map((u) => u.name)).toEqual(['Bob']);
  });

  it('purges soft-deleted records older than a cutoff', async () => {
    const oldDate = new Date(Date.now() - 60 * 24 * 3600_000);
    const recent = new Date();

    await db.insert(users).values([
      { name: 'Old', role: 'user', deletedAt: oldDate },
      { name: 'Recent', role: 'user', deletedAt: recent },
      { name: 'Live', role: 'user' },
    ]);

    const cutoff = new Date(Date.now() - 30 * 24 * 3600_000);
    await hardDelete(db, users, and(onlyDeleted(users), lt(users.deletedAt, cutoff))!);

    const remaining = await db.select().from(users);
    expect(remaining.map((u) => u.name).sort()).toEqual(['Live', 'Recent']);
  });
});

describe('type safety', () => {
  it('rejects tables without a deletedAt column at compile time', () => {
    const noSoftDelete = sqliteTable('foo', {
      id: integer('id').primaryKey(),
    });

    // @ts-expect-error — `noSoftDelete` has no `deletedAt` column
    notDeleted(noSoftDelete);

    // @ts-expect-error — `noSoftDelete` has no `deletedAt` column
    softDelete(db, noSoftDelete);

    // @ts-expect-error — `noSoftDelete` has no `deletedAt` column
    restore(db, noSoftDelete);

    // hardDelete is intentionally not constrained — it works on any table.
    hardDelete(db, noSoftDelete);

    expect(true).toBe(true);
  });
});
