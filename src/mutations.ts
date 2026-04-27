import type { SQL } from 'drizzle-orm';
import type { DeletableDb, SoftDeletable, UpdateableDb } from './types.js';

/**
 * Marks rows as soft-deleted by setting `deletedAt` to the current time.
 *
 * Returns the underlying Drizzle update builder so you can `await` it for
 * the affected-row count, or chain `.returning()` on Postgres / SQLite.
 *
 * @example
 * await softDelete(db, users, eq(users.id, 1));
 *
 * @example
 * // Soft-delete every expired session
 * await softDelete(db, sessions, lt(sessions.expiresAt, new Date()));
 *
 * @example
 * // Without a where clause — soft-deletes the entire table.
 * // Allowed but rarely what you want; pass an explicit condition.
 * await softDelete(db, users);
 */
export function softDelete<TTable extends SoftDeletable>(
  db: UpdateableDb<TTable>,
  table: TTable,
  where?: SQL,
) {
  const builder = db.update(table).set({ deletedAt: new Date() });
  return where ? builder.where(where) : builder;
}

/**
 * Restores soft-deleted rows by setting `deletedAt` back to `null`.
 *
 * @example
 * await restore(db, users, eq(users.id, 1));
 *
 * @example
 * // Restore all rows deleted in the last hour
 * await restore(db, users, gt(users.deletedAt, new Date(Date.now() - 3600_000)));
 */
export function restore<TTable extends SoftDeletable>(
  db: UpdateableDb<TTable>,
  table: TTable,
  where?: SQL,
) {
  const builder = db.update(table).set({ deletedAt: null });
  return where ? builder.where(where) : builder;
}

/**
 * Permanently deletes rows. Pair with {@link onlyDeleted} for a
 * "purge soft-deleted records older than X" job.
 *
 * @example
 * // Hard-delete records that have been in the trash for over 30 days
 * const cutoff = new Date(Date.now() - 30 * 24 * 3600_000);
 * await hardDelete(db, users, and(onlyDeleted(users), lt(users.deletedAt, cutoff)));
 */
export function hardDelete<TTable>(
  db: DeletableDb<TTable>,
  table: TTable,
  where?: SQL,
) {
  const builder = db.delete(table);
  return where ? builder.where(where) : builder;
}
