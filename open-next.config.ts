import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache: every page reads live booking data and is rendered per request.
export default defineCloudflareConfig({});
