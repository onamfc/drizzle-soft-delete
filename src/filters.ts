import { Column, is, isNull, isNotNull, type SQL } from 'drizzle-orm';
import type { SoftDeletable } from './types.js';

/**
 * SQL fragment that matches rows that have **not** been soft-deleted.
 *
 * Pass either a table that follows the `deletedAt` convention, or a
 * specific column for tables with a different name (e.g. `archivedAt`).
 *
 * @example
 * // Convention-based (most common)
 * await db.select().from(users).where(notDeleted(users));
 *
 * @example
 * // Column-based, for non-`deletedAt` column names
 * await db.select().from(posts).where(notDeleted(posts.archivedAt));
 *
 * @example
 * // Compose with other conditions
 * await db.select().from(users).where(and(eq(users.role, 'admin'), notDeleted(users)));
 */
export function notDeleted(column: Column): SQL;
export function notDeleted<T extends SoftDeletable>(table: T): SQL;
export function notDeleted(input: Column | SoftDeletable): SQL {
  if (is(input, Column)) return isNull(input);
  return isNull(input.deletedAt);
}

/**
 * SQL fragment that matches **only** rows that have been soft-deleted.
 * Useful for trash/recycle-bin views or admin "show deleted" toggles.
 *
 * @example
 * await db.select().from(users).where(onlyDeleted(users));
 */
export function onlyDeleted(column: Column): SQL;
export function onlyDeleted<T extends SoftDeletable>(table: T): SQL;
export function onlyDeleted(input: Column | SoftDeletable): SQL {
  if (is(input, Column)) return isNotNull(input);
  return isNotNull(input.deletedAt);
}
