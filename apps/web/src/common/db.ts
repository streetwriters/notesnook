/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

import { EventSourcePolyfill as EventSource } from "event-source-polyfill";
import { DatabasePersistence, NNStorage } from "../interfaces/storage";
import { database, getFeature, getFeatureLimit } from "@notesnook/common";
import { createDialect } from "./sqlite";
import { isFeatureSupported } from "../utils/feature-check";
import { generatePassword } from "../utils/password-generator";
import { deriveKey, useKeyStore } from "../interfaces/key-store";
import { hosts, SubscriptionPlan, SubscriptionStatus } from "@notesnook/core";
import Config from "../utils/config";
import { FileStorage } from "../interfaces/fs";
import {
  FIRST_JOURNAL_ID,
  databaseName,
  getActiveJournalId,
  getJournalKey
} from "./journals";

function getHostUrl(hostUrl: keyof typeof hosts, defaultUrl: string) {
  if (IS_TESTING) return defaultUrl;
  const envValue = import.meta.env[`NN_${hostUrl}`];
  return envValue || defaultUrl;
}

const db = database;
async function initializeDatabase(persistence: DatabasePersistence) {
  performance.mark("start:initializeDatabase");

  // Each journal (.appo) is its own database with its own key.
  const journalId = await getActiveJournalId();
  let databaseKey: ArrayBuffer | undefined;
  if (journalId === FIRST_JOURNAL_ID) {
    databaseKey = await useKeyStore.getState().getValue("databaseKey");
    if (!databaseKey) {
      databaseKey = await deriveKey(generatePassword());
      await useKeyStore.getState().setValue("databaseKey", databaseKey);
    }
  } else databaseKey = await getJournalKey(journalId);

  db.host({
    API_HOST: getHostUrl("API_HOST", "https://api.notesnook.com"),
    AUTH_HOST: getHostUrl("AUTH_HOST", "https://auth.streetwriters.co"),
    SSE_HOST: getHostUrl("SSE_HOST", "https://events.streetwriters.co"),
    ISSUES_HOST: getHostUrl("ISSUES_HOST", "https://issues.streetwriters.co"),
    SUBSCRIPTIONS_HOST: getHostUrl(
      "SUBSCRIPTIONS_HOST",
      "https://subscriptions.streetwriters.co"
    ),
    MONOGRAPH_HOST: getHostUrl("MONOGRAPH_HOST", "https://monogr.ph"),
    NOTESNOOK_HOST: getHostUrl("NOTESNOOK_HOST", "https://notesnook.com"),
    ...Config.get("serverUrls", {})
  });

  const storage = new NNStorage(
    "Notesnook",
    () => useKeyStore.getState(),
    persistence
  );
  await storage.migrate();

  const multiTab = !!globalThis.SharedWorker && isFeatureSupported("opfs");
  database.setup({
    sqliteOptions: {
      dialect: (name, init) =>
        createDialect({
          name: persistence === "memory" ? ":memory:" : name,
          encrypted: persistence !== "memory",
          async: !isFeatureSupported("opfs"),
          init,
          multiTab
        }),
      ...(IS_DESKTOP_APP || isFeatureSupported("opfs")
        ? {
            journalMode: "WAL",
            lockingMode: "exclusive",
            synchronous: "normal"
          }
        : {
            journalMode: "MEMORY",
            lockingMode: "normal",
            // the IndexedDB VFS takes its transaction durability from this
            synchronous: "full"
          }),
      tempStore: "memory",
      pageSize: 8192,
      cacheSize: -32000,
      password:
        persistence === "memory"
          ? undefined
          : Buffer.from(databaseKey).toString("hex"),
      skipInitialization: !IS_DESKTOP_APP && multiTab
    },
    storage: storage,
    eventsource: EventSource,
    fs: FileStorage,
    compressor: () =>
      import("../utils/compressor").then(({ Compressor }) => new Compressor()),
    maxNoteVersions: async () => {
      const limit = await getFeatureLimit(getFeature("maxNoteVersions"));
      return typeof limit.caption === "number" ? limit.caption : undefined;
    },
    batchSize: 100,
    databaseName: databaseName(journalId)
  });

  // if (IS_TESTING) {

  // } else {
  // db.host({
  //   API_HOST: "http://localhost:5264",
  //   AUTH_HOST: "http://localhost:8264",
  //   SSE_HOST: "http://localhost:7264",
  // });
  // const base = `http://localhost`;
  // db.host({
  //   API_HOST: `${base}:5264`,
  //   AUTH_HOST: `${base}:8264`,
  //   SSE_HOST: `${base}:7264`,
  //   ISSUES_HOST: `${base}:2624`,
  //   SUBSCRIPTIONS_HOST: `${base}:9264`
  // });
  // }

  performance.mark("start:initdb");
  await db.init();
  performance.mark("end:initdb");

  if (db.migrations?.required()) {
    await import("../dialogs/migration-dialog").then(({ MigrationDialog }) =>
      MigrationDialog.show({})
    );
  }

  performance.mark("end:initializeDatabase");

  if (IS_TESTING && "isPro" in window) {
    await db.user.setUser({
      // @ts-expect-error just for testing purposes
      subscription: {
        plan: SubscriptionPlan.PRO,
        status: SubscriptionStatus.ACTIVE
      }
    });
  }

  return db;
}

export { db, initializeDatabase };
