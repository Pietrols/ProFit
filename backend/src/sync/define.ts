import type { PgTable } from 'drizzle-orm/pg-core';
import type { z } from 'zod';

// The shape of one synced collection, shared by the files that list them.

export type SyncRow = { id: string; updatedAt: Date; deletedAt: Date | null };

export type CollectionSpec<R, Row extends SyncRow> = {
  table: PgTable;
  schema: z.ZodType<R>;
  // Wire record -> table columns (without the sync columns, which the service fills in).
  toRow: (record: R) => Record<string, unknown>;
  // Table row -> wire record.
  toWire: (row: Row) => R;
};

export const syncWire = (row: SyncRow) => ({
  id: row.id,
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
});

export function define<R, Row extends SyncRow>(spec: CollectionSpec<R, Row>) {
  return spec;
}
