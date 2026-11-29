/**
 * pnpm db:migrate   apply the committed Drizzle SQL migrations to DATABASE_URL (node-postgres).
 */
import { migratePg, pgDb } from "./node-pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const { db, pool } = pgDb({ connectionString: url, max: 1 });
  await migratePg(db);
  await pool.end();
  console.log("Migrations applied.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
