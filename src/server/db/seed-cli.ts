/**
 * pnpm db:seed           seed the demo venue if the database is empty (safe to run twice)
 * pnpm db:seed --reset   wipe all data and seed again
 * Uses DATABASE_URL (node-postgres) when set, else the local PGlite file DB.
 */
import path from "node:path";
import type { Db } from "./types";
import { seedDemo, seedIfEmpty, wipe } from "./seed";

async function main() {
  const reset = process.argv.includes("--reset");
  let db: Db;
  let close = async () => {};
  if (process.env.DATABASE_URL) {
    const { pgDb, migratePg } = await import("./node-pg");
    const { db: pg, pool } = pgDb({ connectionString: process.env.DATABASE_URL });
    await migratePg(pg);
    db = pg;
    close = () => pool.end();
  } else {
    const { createPgliteDb } = await import("./pglite");
    db = await createPgliteDb(path.join(process.cwd(), ".data/pglite"));
  }
  if (reset) {
    await wipe(db);
    await seedDemo(db);
    console.log("Demo data reset.");
  } else {
    console.log((await seedIfEmpty(db)) ? "Demo data seeded." : "Database already has data. Use --reset to start over.");
  }
  await close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
