import { Pool, type PoolConfig } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { MIGRATIONS_DIR, type Db } from "./types";

/** A Drizzle database on a node-postgres pool. The cast keeps one Db type across drivers. */
export function pgDb(config: PoolConfig): { db: Db; pool: Pool } {
  const pool = new Pool(config);
  return { db: drizzle(pool, { schema }) as unknown as Db, pool };
}

/** Apply the committed Drizzle SQL migrations. Plain Node only (reads the migrations folder). */
export async function migratePg(db: Db): Promise<void> {
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  await migrate(db as never, { migrationsFolder: MIGRATIONS_DIR });
}
