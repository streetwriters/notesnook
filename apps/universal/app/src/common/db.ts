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

import { database, getFeature, getFeatureLimit } from "@notesnook/common";
import { hosts, SubscriptionPlan, SubscriptionStatus } from "@notesnook/core";
import {
  attachmentFiles,
  compression,
  databaseHost,
  environment,
  type DatabasePersistence
} from "@platform";
import Config from "../utils/config";

function getHostUrl(hostUrl: keyof typeof hosts, defaultUrl: string) {
  if (environment.isTesting) return defaultUrl;
  return environment.hosts?.[hostUrl] || defaultUrl;
}

const db = database;
async function initializeDatabase(persistence: DatabasePersistence) {
  performance.mark("start:initializeDatabase");

  const databaseKey = await databaseHost.getDatabaseKey();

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

  const storage = await databaseHost.createStorage(persistence);
  database.setup({
    sqliteOptions: {
      dialect: (name, init) =>
        databaseHost.createDialect({
          name: persistence === "memory" ? ":memory:" : name,
          encrypted: persistence !== "memory",
          init
        }),
      journalMode: databaseHost.journalMode,
      lockingMode: databaseHost.lockingMode,
      tempStore: "memory",
      synchronous: "normal",
      pageSize: 8192,
      cacheSize: -32000,
      password:
        persistence === "memory"
          ? undefined
          : Buffer.from(
              typeof databaseKey === "string"
                ? databaseKey
                : new Uint8Array(databaseKey)
            ).toString("hex"),
      skipInitialization: !!databaseHost.skipInitialization
    },
    storage,
    eventsource: databaseHost.eventSource as typeof EventSource,
    fs: attachmentFiles.storage,
    compressor: async () => compression,
    maxNoteVersions: async () => {
      const limit = await getFeatureLimit(getFeature("maxNoteVersions"));
      return typeof limit.caption === "number" ? limit.caption : undefined;
    },
    batchSize: 100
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

  if (environment.isTestingPro) {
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
