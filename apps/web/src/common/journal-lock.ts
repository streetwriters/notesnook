import { db } from "./db";
import { pendingSaveActivity } from "../utils/pending-saves";

export const LOGOUT_IDLE_MS = 10 * 60 * 1000;

export function shouldLogoutOnLock(
  now: number,
  lastModification: number,
  pending: boolean
) {
  return !pending && now - lastModification >= LOGOUT_IDLE_MS;
}

/** Check persisted content activity as well as editor saves still in memory. */
export async function logoutIfJournalUnmodified() {
  const state = await db.appoSync.getState();
  if (!state?.token) return false;
  const tables = [
    "notes",
    "content",
    "notebooks",
    "relations",
    "tags",
    "colors",
    "reminders",
    "attachments"
  ] as const;
  const timestamps = await Promise.all(
    tables.map((table) =>
      db
        .sql()
        .selectFrom(table)
        .select((eb) => eb.fn.max<number>("dateModified").as("last"))
        .executeTakeFirst()
    )
  );
  const journalNameModifiedAt = await db.kv().lastModified("journalName");
  const activity = pendingSaveActivity();
  const lastModification = Math.max(
    activity.lastScheduledSaveAt,
    journalNameModifiedAt,
    ...timestamps.map((row) => row?.last || 0)
  );
  if (!shouldLogoutOnLock(Date.now(), lastModification, activity.pending))
    return false;
  await db.appoSync.endOnlineSession();
  return true;
}
