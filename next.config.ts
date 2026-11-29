import type { NextConfig } from "next";

// OpenNext (`pnpm cf:build`) runs `next build` with NEXT_PRIVATE_STANDALONE=true. That build targets
// Cloudflare Workers, which always use Hyperdrive, so PGlite and its WASM are swapped for a stub.
const isWorkersBuild = process.env.NEXT_PRIVATE_STANDALONE === "true";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PGlite ships WASM and data files; keep it (and pg) out of the server bundle.
  serverExternalPackages: isWorkersBuild ? ["pg"] : ["@electric-sql/pglite", "pg"],
  // The local PGlite dev database is never part of a deployable build.
  outputFileTracingExcludes: { "*": [".data/**"] },
  webpack(config, { isServer, webpack }) {
    if (isWorkersBuild && isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^\.\/pglite$/, (resource: { context: string; request: string }) => {
          if (/[\\/]src[\\/]server[\\/]db$/.test(resource.context)) resource.request = "./pglite-stub";
        }),
      );
      config.resolve.alias = { ...config.resolve.alias, "@electric-sql/pglite": false };
    }
    return config;
  },
};

export default nextConfig;
