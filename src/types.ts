import type { Column, SQL } from 'drizzle-orm';

/**
 * A table (or column container) that follows the soft-delete convention:
 * exposes a nullable `deletedAt` column.
 *
 * The library enforces this at the type level — passing a table without a
 * `deletedAt` column to {@link softDelete}, {@link restore}, or the table
 * form of {@link notDeleted} / {@link onlyDeleted} is a compile error.
 */
export type SoftDeletable = { readonly deletedAt: Column };

/**
 * A Drizzle database object that exposes `.update(table)`. Matches
 * `drizzle()` return values across all supported dialects (Postgres,
 * MySQL, SQLite) without depending on dialect-specific imports.
 */
export type UpdateableDb<TTable> = {
  update: (table: TTable) => {
    set: (values: { deletedAt: Date | null }) => {
      where: (condition: SQL) => unknown;
    } & PromiseLike<unknown>;
  };
};

/**
 * A Drizzle database object that exposes `.delete(table)`.
 */
export type DeletableDb<TTable> = {
  delete: (table: TTable) => {
    where: (condition: SQL) => unknown;
  } & PromiseLike<unknown>;
};
