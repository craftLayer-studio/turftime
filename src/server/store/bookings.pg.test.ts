import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { istToEpoch } from "@/domain";
import type { Db } from "../db/client";
import { migratePg, pgDb } from "../db/node-pg";
import { orgs, slotClaims } from "../db/schema";
import { DEMO_ORG_ID, seedDemo, seedIfEmpty, wipe } from "../db/seed";
import { createHold, createStaffBooking } from "./bookings";
import { StoreError } from "./errors";
import { LATER, NOW, STAFF, player } from "./test-utils";

/**
 * The no-double-booking guarantee on a real Postgres server, with truly concurrent connections
 * (PGlite runs one query at a time). Runs only when TEST_DATABASE_URL points at a throwaway database:
 *   TEST_DATABASE_URL=postgres://localhost:5432/turftime_test pnpm test
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("no double booking on real Postgres", () => {
  let db: Db;
  let end: () => Promise<void>;
  let venueToken: string;

  beforeAll(async () => {
    const { db: pg, pool } = pgDb({ connectionString: url, max: 20 });
    db = pg;
    end = () => pool.end();
    await migratePg(db);
  });
  afterAll(async () => end?.());

  beforeEach(async () => {
    await wipe(db);
    await seedDemo(db, NOW);
    const [org] = await db.select().from(orgs).where(eq(orgs.id, DEMO_ORG_ID));
    venueToken = org.publicToken;
  });

  it("seeds idempotently", async () => {
    expect(await seedIfEmpty(db, NOW)).toBe(false);
    expect(await db.select().from(orgs)).toHaveLength(1);
  });

  it("lets exactly one of many concurrent holds win the same slot", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        createHold(db, venueToken, { resourceId: "res_cricket", dateKey: LATER, startMin: 1200, slots: 1, splitCount: 1, ...player(i) }, NOW),
      ),
    );
    const failed = attempts.filter((a): a is PromiseRejectedResult => a.status === "rejected");
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    for (const f of failed) expect((f.reason as StoreError).status).toBe(409);
    const claims = await db.select().from(slotClaims).where(eq(slotClaims.startsAt, new Date(istToEpoch(LATER, 1200))));
    expect(claims.filter((c) => c.resourceId === "res_cricket")).toHaveLength(1);
  });

  it("blocks overlapping online, walk-in and marketplace bookings across connections", async () => {
    for (let round = 0; round < 9; round++) {
      const startMin = 7 * 60 + round * 120;
      const results = await Promise.allSettled([
        createHold(db, venueToken, { resourceId: "res_cricket", dateKey: LATER, startMin, slots: 1, splitCount: 1, ...player(round) }, NOW),
        createStaffBooking(db, STAFF, { resourceId: "res_cricket", dateKey: LATER, startMin, slots: 1, source: "walkin", ...player(100 + round), payment: "cash" }, NOW),
        createStaffBooking(db, STAFF, { resourceId: "res_cricket", dateKey: LATER, startMin: startMin - 60, slots: 2, source: "marketplace", consentService: false, consentMarketing: false, payment: "later" }, NOW),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      for (const r of results) if (r.status === "rejected") expect((r.reason as StoreError).status).toBe(409);
      const claims = await db.select().from(slotClaims).where(eq(slotClaims.startsAt, new Date(istToEpoch(LATER, startMin))));
      expect(claims.filter((c) => c.resourceId === "res_cricket")).toHaveLength(1);
    }
  });
});
