import path from "node:path";
import type { Db } from "./types";

export type { Db, DbOrTx, Tx } from "./types";
export { MIGRATIONS_DIR } from "./types";

/**
 * Database access, by environment:
 * - Cloudflare Workers: node-postgres through the HYPERDRIVE binding, one pool per request
 *   (Hyperdrive does the real pooling; a client must never be shared across requests).
 *   Migrations and seeding run separately (`pnpm db:migrate`, `pnpm db:seed`).
 * - Plain Node with DATABASE_URL: one shared node-postgres pool, migrated and auto-seeded.
 * - Otherwise (dev): a PGlite file DB at ./.data/pglite, migrated and auto-seeded.
 * Tests use in-memory PGlite from ./pglite directly.
 */

type CloudflareRequest = { env: CloudflareEnv; ctx: object };

const workerDbs = new WeakMap<object, Db>();

async function cloudflareRequest(): Promise<CloudflareRequest | null> {
  // Set by the OpenNext Worker for every request; absent under plain Node and `next dev`.
  const ctx = (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")];
  if (!ctx) return null;
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const cf = getCloudflareContext();
  return { env: cf.env, ctx: cf.ctx };
}

async function workerDb(cf: CloudflareRequest): Promise<Db> {
  const existing = workerDbs.get(cf.ctx);
  if (existing) return existing;
  const { pgDb } = await import("./node-pg");
  // maxUses: 1 so a connection is never reused after its request; Hyperdrive keeps the warm pool.
  const { db } = pgDb({ connectionString: cf.env.HYPERDRIVE.connectionString, maxUses: 1 });
  workerDbs.set(cf.ctx, db);
  return db;
}

const globalForDb = globalThis as unknown as { __turftimeDb?: Promise<Db> };

/** App database. On Workers it is scoped to the current request; elsewhere it is shared. */
export async function getDb(): Promise<Db> {
  const cf = await cloudflareRequest();
  if (cf) return workerDb(cf);
  if (!globalForDb.__turftimeDb) {
    globalForDb.__turftimeDb = (async () => {
      const url = process.env.DATABASE_URL;
      let db: Db;
      if (url) {
        const { pgDb, migratePg } = await import("./node-pg");
        db = pgDb({ connectionString: url, max: 10 }).db;
        await migratePg(db);
      } else {
        const { createPgliteDb } = await import("./pglite");
        db = await createPgliteDb(path.join(process.cwd(), ".data/pglite"));
      }
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(db);
      return db;
    })().catch((err) => {
      globalForDb.__turftimeDb = undefined;
      throw err;
    });
  }
  return globalForDb.__turftimeDb;
}
