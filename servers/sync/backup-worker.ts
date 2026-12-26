import { createBackup } from "./src/backup-engine";
import type { D1Database } from "./src/types";

// Deploy as a separate Cron Worker bound to the same D1 database as HQ.
export default {
  async scheduled(event: { scheduledTime: number }, env: { DB: D1Database }) {
    await createBackup(env.DB, true, event.scheduledTime);
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  }
};
