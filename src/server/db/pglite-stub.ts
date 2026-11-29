import type { Db } from "./types";

/** Stand-in for ./pglite in the Cloudflare Workers build. The Worker always uses Hyperdrive. */
export async function createPgliteDb(): Promise<Db> {
  throw new Error("PGlite is not available on Cloudflare Workers; the HYPERDRIVE binding is required.");
}
