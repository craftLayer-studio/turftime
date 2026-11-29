import path from "node:path";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type * as schema from "./schema";

/** One Db type across drivers (PGlite, node-postgres); they share Drizzle's query builder surface. */
export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

export const MIGRATIONS_DIR = path.join(process.cwd(), "src/server/db/migrations");
