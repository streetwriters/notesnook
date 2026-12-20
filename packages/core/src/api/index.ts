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

import { Notes } from "../collections/notes.js";
import { Crypto, CryptoAccessor } from "../utils/crypto.js";
import { FileStorage, FileStorageAccessor } from "../database/fs.js";
import { Notebooks } from "../collections/notebooks.js";
import Trash from "../collections/trash.js";
import Sync, { SyncOptions } from "./sync/index.js";
import { AppoSync } from "./appo-sync/index.js";
import { Tags } from "../collections/tags.js";
import { Colors } from "../collections/colors.js";
import Vault from "./vault.js";
import Lookup from "./lookup.js";
import { Content } from "../collections/content.js";
import Backup from "../database/backup.js";
import Hosts from "../utils/constants.js";
import { EVENTS } from "../common.js";
import { LegacySettings } from "../collections/legacy-settings.js";
import Migrations from "./migrations.js";
import UserManager from "./user-manager.js";
import http from "../utils/http.js";
import { Monographs } from "./monographs.js";
import { Monographs as MonographsCollection } from "../collections/monographs.js";
import { Offers } from "./offers.js";
import { Attachments } from "../collections/attachments.js";
import { Debug } from "./debug.js";
import { Mutex } from "async-mutex";
import { NoteHistory } from "../collections/note-history.js";
import MFAManager from "./mfa-manager.js";
import EventManager from "../utils/event-manager.js";
import { Pricing } from "./pricing.js";
import { logger } from "../logger.js";
import { Shortcuts } from "../collections/shortcuts.js";
import { Reminders } from "../collections/reminders.js";
import { Relations } from "../collections/relations.js";
import Subscriptions from "./subscriptions.js";
import { InboxItemsHistory } from "../collections/inbox-items-history.js";
import {
  CompressorAccessor,
  ConfigStorageAccessor,
  ICompressor,
  IFileStorage,
  IStorage,
  KVStorageAccessor,
  StorageAccessor
} from "../interfaces.js";
import TokenManager from "./token-manager.js";
import { Attachment } from "../types.js";
import { Settings } from "../collections/settings.js";
import {
  DatabaseAccessor,
  DatabaseSchema,
  RawDatabaseSchema,
  SQLiteOptions,
  changeDatabasePassword,
  createDatabase,
  initializeDatabase
} from "../database/index.js";
import { Kysely, Transaction, sql } from "@streetwriters/kysely";
import { CachedCollection } from "../database/cached-collection.js";
import { Vaults } from "../collections/vaults.js";
import { KVStorage } from "../database/kv.js";
import {
  assertOutsideTransaction,
  runInTransactionScope
} from "../utils/transaction-scope.js";
import { isScopeable, scopeTo } from "../database/scope.js";
import { Sanitizer } from "../database/sanitizer.js";
import { createTriggers, dropTriggers } from "../database/triggers.js";
import { NNMigrationProvider } from "../database/migrations.js";
import { ConfigStorage } from "../database/config.js";
import { LazyPromise } from "../utils/lazy-promise.js";
import { InboxApiKeys } from "./inbox-api-keys.js";
import { Circle } from "./circle.js";
import { Wrapped } from "./wrapped.js";
import { PendingSyncItems } from "../database/pending-sync-items.js";

type EventSourceConstructor = new (
  uri: string,
  init: EventSourceInit & { headers?: Record<string, string> }
) => EventSource;
type Options = {
  sqliteOptions: SQLiteOptions;
  storage: IStorage;
  eventsource?: EventSourceConstructor;
  fs: IFileStorage;
  compressor: () => Promise<ICompressor>;
  maxNoteVersions: () => Promise<number | undefined>;
  batchSize: number;
  /** Name of the SQLite database. Appojournal keeps one per journal. */
  databaseName?: string;
};

// const DIFFERENCE_THRESHOLD = 20 * 1000;
// const MAX_TIME_ERROR_FAILURES = 5;
/**
 * The database passed to `db.transaction`. All of its collections run on the
 * transaction.
 */
export type TransactionDatabase = Database & {
  /**
   * Runs `effect` after the outermost transaction has committed, never if it
   * rolls back.
   */
  afterCommit(effect: () => void): void;
};

class Database {
  isInitialized = false;
  eventManager = new EventManager();
  sseMutex = new Mutex();
  sseRetries = 0;
  sseRetryTimeout?: ReturnType<typeof setTimeout>;
  _fs?: FileStorage;
  _compressor?: Promise<ICompressor>;
  private databaseReady = new LazyPromise<
    Kysely<DatabaseSchema> | Transaction<DatabaseSchema>
  >();

  storage: StorageAccessor = () => {
    if (!this.options?.storage)
      throw new Error(
        "Database not initialized. Did you forget to call db.setup()?"
      );
    return this.options.storage;
  };

  fs: FileStorageAccessor = () => {
    if (!this.options?.fs)
      throw new Error(
        "Database not initialized. Did you forget to call db.setup()?"
      );
    return (
      this._fs ||
      (this._fs = new FileStorage(
        this.options.fs,
        this.tokenManager,
        this.eventManager
      ))
    );
  };

  crypto: CryptoAccessor = () => {
    if (!this.options)
      throw new Error(
        "Database not initialized. Did you forget to call db.setup()?"
      );
    return new Crypto(this.storage);
  };

  compressor: CompressorAccessor = () => {
    if (!this.options?.compressor)
      throw new Error(
        "Database not initialized. Did you forget to call db.setup()?"
      );
    return this._compressor || (this._compressor = this.options.compressor());
  };

  private _sql?: Kysely<DatabaseSchema>;
  sql: DatabaseAccessor = () => {
    assertOutsideTransaction();

    if (!this._sql)
      throw new Error(
        "Database not initialized. Did you forget to call db.init()?"
      );
    return this._sql;
  };

  private _kv = new KVStorage(this.databaseReady.promise);
  kv: KVStorageAccessor = () => {
    assertOutsideTransaction();
    return this._kv;
  };
  pendingSyncItems = new PendingSyncItems(
    this.sql as unknown as DatabaseAccessor<RawDatabaseSchema>
  );
  private _config: ConfigStorage = new ConfigStorage(
    this.databaseReady.promise
  );
  config: ConfigStorageAccessor = () => {
    assertOutsideTransaction();
    return this._config;
  };

  /**
   * Runs `executor` in a transaction. `tx` is a copy of this database whose
   * collections all run on the transaction: use it instead of `db` for
   * everything inside `executor`.
   *
   * ```ts
   * await db.transaction(async (tx) => {
   *   await tx.relations.unlinkOfType("tag", ids);
   *   await tx.tags.collection.softDelete(ids);
   * });
   * ```
   *
   * `tx.afterCommit(effect)` runs `effect` once the transaction has committed
   * (and never if it rolls back). Use it for everything that is not in the
   * database, like in-memory caches. It exists only on `tx` so it is always
   * clear which transaction an effect belongs to.
   *
   * Everything is committed if `executor` resolves and rolled back if it
   * throws. `tx.transaction` joins the running transaction, so a nested
   * executor commits or rolls back with it. Events and `afterCommit` effects
   * are held back until the transaction has committed.
   */
  transaction = async <T = void>(
    executor: (tx: TransactionDatabase) => Promise<T>
  ): Promise<T> => {
    const effects: (() => void)[] = [];
    const result = await this.sql()
      .transaction()
      .execute((tr) =>
        runInTransactionScope(() => executor(this.scope(tr, effects)))
      );
    this.runEffects(effects);
    return result;
  };

  private runEffects(effects: (() => void)[]) {
    for (const effect of effects) {
      try {
        effect();
      } catch (e) {
        logger.error(e, "Failed to run an after-commit effect");
      }
    }
  }

  private scope(tr: Transaction<DatabaseSchema>, effects: (() => void)[]) {
    const tx = Object.create(this) as TransactionDatabase;
    tx.sql = () => tr;
    tx.afterCommit = (effect) => void effects.push(effect);

    // events are only sent once the transaction is committed
    const events: EventManager = Object.create(this.eventManager);
    events.publish = (name, ...args) =>
      tx.afterCommit(() => this.eventManager.publish(name, ...args));
    tx.eventManager = events;

    // kv & config live in the same database, so they must use the transaction
    const kv = new KVStorage(Promise.resolve(tr));
    const config = new ConfigStorage(Promise.resolve(tr));
    tx.kv = () => kv;
    tx.config = () => config;

    // transactions can't be nested, so a nested one joins this one
    tx.transaction = (executor) => executor(tx);

    // Everything that was created with the database (collections, managers)
    // is re-bound to `tx`, so nothing can be forgotten. Copies are made on
    // first use, most transactions only touch a few of them.
    for (const key of Object.keys(this)) {
      if (!isScopeable((this as any)[key], this)) continue;
      let scoped: object | undefined;
      Object.defineProperty(tx, key, {
        enumerable: true,
        configurable: true,
        get: () => (scoped ||= scopeTo((this as any)[key], tx))
      });
    }
    return tx;
  }

  options!: Options;
  eventSource?: EventSource | null;

  tokenManager = new TokenManager(this.kv, this.eventManager);
  mfa = new MFAManager(this.tokenManager);
  subscriptions = new Subscriptions(this);
  circle = new Circle(this);
  offers = Offers;
  debug = new Debug();
  pricing = Pricing;

  user = new UserManager(this);
  syncer = new Sync(this);
  /** Optional end-to-end encrypted online sync (Appojournal server). */
  appoSync = new AppoSync(this);
  vault = new Vault(this);
  lookup = new Lookup(this);
  backup = new Backup(this);
  migrations = new Migrations(this);
  monographs = new Monographs(this);
  trash = new Trash(this);
  sanitizer = new Sanitizer(this.sql);

  monographsCollection = new MonographsCollection(this);
  notebooks = new Notebooks(this);
  tags = new Tags(this);
  colors = new Colors(this);
  content = new Content(this);
  attachments = new Attachments(this);
  noteHistory = new NoteHistory(this);
  shortcuts = new Shortcuts(this);
  reminders = new Reminders(this);
  relations = new Relations(this);
  notes = new Notes(this);
  vaults = new Vaults(this);
  settings = new Settings(this);

  inboxApiKeys = new InboxApiKeys(this, this.tokenManager);
  inboxItemsHistory = new InboxItemsHistory(this);

  wrapped = new Wrapped(this);

  /**
   * @deprecated only kept here for migration purposes
   */
  legacyTags = new CachedCollection(this.storage, "tags");
  /**
   * @deprecated only kept here for migration purposes
   */
  legacyColors = new CachedCollection(this.storage, "colors");
  /**
   * @deprecated only kept here for migration purposes
   */
  legacyNotes = new CachedCollection(this.storage, "notes");
  /**
   * @deprecated only kept here for migration purposes
   */
  legacySettings = new LegacySettings(this);
  // constructor() {
  //   this.sseMutex = new Mutex();
  //   // this.lastHeartbeat = undefined; // { local: 0, server: 0 };
  //   // this.timeErrorFailures = 0;
  // }

  setup(options: Options) {
    this.options = options;
  }

  async reset() {
    await this.storage().clear();

    await dropTriggers(this.sql());
    for (const statement of [
      "PRAGMA writable_schema = 1",
      "DELETE FROM sqlite_master",
      "PRAGMA writable_schema = 0",
      "VACUUM",
      "PRAGMA integrity_check"
    ]) {
      await sql.raw(statement).execute(this.sql());
    }

    await initializeDatabase(
      this.sql().withTables(),
      new NNMigrationProvider(),
      this.options.databaseName || "notesnook"
    );
    await this.onInit(this.sql() as unknown as Kysely<RawDatabaseSchema>);
    await this.initCollections();
    return true;
  }

  async changePassword(password?: string) {
    if (!this._sql) return;
    await changeDatabasePassword(this._sql, password);
  }

  private initPromise?: Promise<void>;
  init() {
    this.initPromise ||= this.initialize().catch((e) => {
      this.initPromise = undefined;
      throw e;
    });
    return this.initPromise;
  }

  private async initialize() {
    if (!this.options)
      throw new Error(
        "options not specified. Did you forget to call db.setup()?"
      );

    this.eventManager.subscribeMulti(
      [EVENTS.userLoggedIn, EVENTS.userFetched],
      this.connectSSE,
      this
    );
    this.eventManager.subscribe(EVENTS.tokenRefreshed, () =>
      this.connectSSE({ force: true })
    );
    // the plan, which sets how much history to keep, is only certain once the
    // user was fetched from the server
    this.eventManager.subscribe(EVENTS.userFetched, () => {
      this.noteHistory.cleanupInBackground();
    });
    this.eventManager.subscribe(
      EVENTS.attachmentDeleted,
      async (attachment: Attachment) => {
        await this.fs().cancel(attachment.hash);
      }
    );
    this.eventManager.subscribe(EVENTS.userLoggedOut, async () => {
      await this.monographs.clear();
      await this.fs().clear();
      this.disconnectSSE();
    });

    this._sql = (await createDatabase<RawDatabaseSchema>(
      this.options.databaseName || "notesnook",
      {
        ...this.options.sqliteOptions,
        migrationProvider: new NNMigrationProvider(),
        onInit: (db) => this.onInit(db)
      }
    )) as unknown as Kysely<DatabaseSchema>;
    this.databaseReady.resolve(this._sql);

    await this.sanitizer.init();

    await this.initCollections();

    await this.migrations.init();
    this.isInitialized = true;
    if (this.migrations.required()) {
      logger.warn("Database migration is required.");
    }
  }

  private async onInit(db: Kysely<RawDatabaseSchema>) {
    await createTriggers(db);
  }

  async initCollections() {
    await this.legacySettings.init();
    // collections

    await this.settings.init();
    await this.notebooks.init();
    await this.tags.init();
    await this.colors.init();
    await this.content.init();
    await this.attachments.init();
    await this.noteHistory.init();
    await this.shortcuts.init();
    await this.reminders.init();
    await this.relations.init();
    await this.notes.init();
    await this.vaults.init();
    await this.monographsCollection.init();

    await this.inboxItemsHistory.init();

    await this.trash.init();

    // legacy collections
    await this.legacyTags.init();
    await this.legacyColors.init();
    await this.legacyNotes.init();

    // we must not wait on network requests that's why
    // no await
    this.monographs.refresh().catch(logger.error);
  }

  disconnectSSE() {
    clearTimeout(this.sseRetryTimeout);
    if (!this.eventSource) return;
    this.eventSource.onopen = null;
    this.eventSource.onmessage = null;
    this.eventSource.onerror = null;
    this.eventSource.close();
    this.eventSource = null;
  }

  /**
   *
   * @param {{force: boolean, error: any}} args
   */
  async connectSSE(args?: { force: boolean }) {
    await this.sseMutex.runExclusive(async () => {
      const forceReconnect = args && args.force;
      const EventSource = this.options.eventsource;
      if (
        !EventSource ||
        (!forceReconnect &&
          this.eventSource &&
          this.eventSource.readyState === this.eventSource.OPEN)
      )
        return;
      this.disconnectSSE();

      const token = await this.tokenManager.getAccessToken();
      if (!token) return;

      this.eventSource = new EventSource(`${Hosts.SSE_HOST}/sse`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      this.eventSource.onopen = async () => {
        this.sseRetries = 0;
        logger.log("SSE: opened channel successfully!");
      };

      this.eventSource.onerror = (error) => {
        logger.error(error, "SSE: error");
        if ((error as { status?: number }).status !== 401) return;

        // refreshing publishes tokenRefreshed, which reconnects; back off in case the session is dead
        const delay = Math.min(5000 * 2 ** this.sseRetries++, 5 * 60 * 1000);
        clearTimeout(this.sseRetryTimeout);
        this.sseRetryTimeout = setTimeout(
          () => this.tokenManager.getAccessToken(undefined, true),
          delay
        );
      };

      this.eventSource.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data);
          const data = JSON.parse(message.data);
          switch (message.type) {
            case "upgrade": {
              const user = await this.user.getUser();
              if (!user) break;
              user.subscription = data;
              await this.user.setUser(user);
              this.eventManager.publish(EVENTS.userSubscriptionUpdated, data);
              await this.tokenManager._refreshToken(true);
              break;
            }
            case "logout": {
              await this.user.logout(true, data.reason || "Unknown.");
              break;
            }
            case "emailConfirmed": {
              await this.tokenManager._refreshToken(true);
              await this.user.fetchUser();
              this.eventManager.publish(EVENTS.userEmailConfirmed);
              break;
            }
            case "triggerSync": {
              this.eventManager.publish(
                EVENTS.databaseSyncRequested,
                true,
                false
              );
              break;
            }
            case "inboxUpdated": {
              await this.user.fetchUser();
              break;
            }
          }
        } catch (e) {
          logger.error("SSE: Unsupported message. Message = ", event.data);
          return;
        }
      };
    });
  }

  async lastSynced() {
    return (await this.kv().read("lastSynced")) || 0;
  }

  setLastSynced(lastSynced: number) {
    return this.kv().write("lastSynced", lastSynced);
  }

  /**
   * Appojournal syncs only with its own server, and only when the user
   * chose online mode. In local-only mode this does nothing.
   */
  async sync(options: SyncOptions) {
    if (!(await this.appoSync.isLoggedIn())) return true;
    return this.appoSync.sync(options);
  }

  hasUnsyncedChanges() {
    return this.syncer.sync.collector.hasUnsyncedChanges();
  }

  host(hosts: typeof Hosts) {
    Hosts.AUTH_HOST = hosts.AUTH_HOST || Hosts.AUTH_HOST;
    Hosts.API_HOST = hosts.API_HOST || Hosts.API_HOST;
    Hosts.SSE_HOST = hosts.SSE_HOST || Hosts.SSE_HOST;
    Hosts.SUBSCRIPTIONS_HOST =
      hosts.SUBSCRIPTIONS_HOST || Hosts.SUBSCRIPTIONS_HOST;
    Hosts.ISSUES_HOST = hosts.ISSUES_HOST || Hosts.ISSUES_HOST;
    Hosts.MONOGRAPH_HOST = hosts.MONOGRAPH_HOST || Hosts.MONOGRAPH_HOST;
    Hosts.NOTESNOOK_HOST = hosts.NOTESNOOK_HOST || Hosts.NOTESNOOK_HOST;
  }

  version() {
    return http.get(`${Hosts.API_HOST}/version`);
  }

  async announcements() {
    let url = `${Hosts.API_HOST}/announcements/active`;
    const user = await this.user.getUser();
    if (user) url += `?userId=${user.id}`;
    return http.get(url);
  }
}

export default Database;
