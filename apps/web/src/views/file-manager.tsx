import { checkImportedFolders } from "../common/folder-depth";
import { useEffect, useRef, useState } from "react";
import { saveAs } from "file-saver";
import { db } from "../common/db";
import {
  TreeEntry,
  TreeParent,
  createFolderIn,
  createNoteIn,
  getTreeChildren,
  moveInTree,
  openFolderCover,
  refreshStores,
  trashNoteBranch
} from "../common/note-tree";
import {
  backupFile,
  countNodes,
  ImportedNode,
  importNodes,
  readAppotreeFile
} from "../common/appotree-io";
import { createJournal, switchJournal } from "../common/journals";
import {
  cleanJournalName,
  isSharedReadOnly,
  useStore as useOnlineSyncStore
} from "../stores/online-sync-store";
import { useStore as notebooks } from "../stores/notebook-store";
import { Folder, Note, ChevronRight } from "../components/icons";
import "./file-manager.css";

type Mode =
  | "list"
  | "folder"
  | "note"
  | "rename"
  | "move"
  | "delete"
  | "backup"
  | "upload"
  | "unlock"
  | "import";
const root: TreeParent = { type: "root" };
function locationOf(e: TreeEntry): TreeParent {
  return { type: e.type, id: e.item.id };
}
export function FileManager({
  close,
  open,
  title,
  initialMode = "list"
}: {
  close: () => void;
  open: (id: string) => void;
  title: string;
  initialMode?: "list" | "backup" | "upload";
}) {
  const username = useOnlineSyncStore((s) => s.username);
  const readOnly = useOnlineSyncStore(isSharedReadOnly);
  const [importOnline, setImportOnline] = useState(!!username);
  const [importOptions, setImportOptions] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLElement>(null);
  const [path, setPath] = useState<TreeEntry[]>([]),
    [rows, setRows] = useState<TreeEntry[]>([]);
  const [mode, setMode] = useState<Mode>(initialMode),
    [selected, select] = useState<TreeEntry>();
  const [name, setName] = useState(""),
    [query, search] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const [password, pass] = useState(""),
    [check, repeat] = useState(""),
    [plain, setPlain] = useState(false);
  const [file, setFile] = useState<File>(),
    [ready, setReady] = useState<File>(),
    [nodes, setNodes] = useState<ImportedNode[]>([]);
  const current = path[path.length - 1],
    parent = current ? locationOf(current) : root;
  const pathTitle = current?.item.title || "I miei quaderni";
  const moving = mode === "move",
    browsing = mode === "list" || moving;
  const chosen = selected?.item.title || "Senza titolo";
  const headings = {
    list: pathTitle,
    move: "Sposta qui",
    rename: "Rinomina",
    folder: "Nuova cartella",
    note: "Nuova nota",
    delete: "Sposta nel cestino",
    backup: "Esporta",
    upload: "Carica backup",
    unlock: "Apri backup",
    import: "Importa"
  };
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    let stale = false;
    setRows([]);
    search("");
    getTreeChildren(parent)
      .then((list) => {
        if (!stale) setRows(list);
      })
      .catch((e) => fail(e.message));
    return () => {
      stale = true;
    };
  }, [path]);
  useEffect(() => {
    viewport.current?.scrollTo(0, 0);
  }, [mode, path]);
  function change(m: Mode, e?: TreeEntry) {
    if (isSharedReadOnly(useOnlineSyncStore.getState()) && m !== "list" && m !== "backup")
      return;
    setMode(m);
    select(e);
    setName(e?.item.title || "");
    pass("");
    repeat("");
    setPlain(false);
    setReady(undefined);
    fail("");
    search("");
    setNodes([]);
    setFile(undefined);
  }
  function done() {
    if (initialMode !== "list") {
      close();
      return;
    }
    change("list");
    setPath([...path]);
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(
        e instanceof SyntaxError
          ? "File non valido o danneggiato."
          : (e as Error).message || "Operazione non riuscita."
      );
    } finally {
      setBusy(false);
    }
  }
  async function read(f: File, pw?: string) {
    if (!/\.(appo|opml|xml|json)$/i.test(f.name))
      throw Error("Scegli un file .appo, .opml, .xml o .json.");
    const text = await f.text();
    if (
      !pw &&
      text.trimStart().startsWith("{") &&
      JSON.parse(text)?.version === 2
    ) {
      change("unlock");
      setFile(f);
      return;
    }
    const { nodes: items, title: backupTitle } = await readAppotreeFile(
      f.name,
      text,
      async () => pw
    );
    if (!items.length) throw Error("Il file non contiene note.");
    checkImportedFolders(items);
    change("import");
    setNodes(items);
    setName(
      (initialMode === "upload" && backupTitle) ||
        f.name.replace(/\.[^.]+$/, "") ||
        "Importazione"
    );
  }
  async function submit() {
    if (isSharedReadOnly(useOnlineSyncStore.getState()) && mode !== "backup")
      throw Error("Questo quaderno è in sola lettura.");
    const value = name.trim();
    if (["folder", "note", "rename", "import"].includes(mode) && !value)
      throw Error("Inserisci un nome.");
    switch (mode) {
      case "folder":
        await createFolderIn(parent, value);
        break;
      case "note":
        open(await createNoteIn(parent, value));
        return;
      case "rename":
        if (selected!.type === "note")
          await db.notes.add({ id: selected!.item.id, title: value });
        else await db.notebooks.add({ id: selected!.item.id, title: value });
        await refreshStores();
        break;
      case "move":
        if (
          !(await moveInTree(
            locationOf(selected!) as Exclude<TreeParent, { type: "root" }>,
            parent
          ))
        )
          throw Error("Scegli una destinazione esterna all’elemento.");
        break;
      case "delete":
        if (selected!.type === "note") await trashNoteBranch(selected!.item.id);
        else await notebooks.getState().delete(selected!.item.id);
        break;
      case "unlock":
        await read(file!, password);
        return;
      case "import":
        if (initialMode === "upload") {
          const name = cleanJournalName(value);
          let session;
          if (importOnline && username) {
            const space = await db.appoSync.createJournal(name);
            session = { ...(await db.appoSync.exportSession()), space };
          }
          const id = await createJournal(name, session, false, nodes);
          await switchJournal(id);
          return;
        }
        await importNodes(nodes, value, parent);
        break;
      case "backup":
        if (!plain && password !== check)
          throw Error("Le password non coincidono.");
        setReady(
          await backupFile(
            selected ? chosen : title,
            selected,
            plain ? undefined : password
          )
        );
        pass("");
        repeat("");
        return;
    }
    done();
  }
  const list = rows.filter(
    (e) =>
      (!moving ||
        (e.item.id !== selected?.item.id &&
          (selected?.type === "note" || e.type === "notebook"))) &&
      (e.item.title || "").toLowerCase().includes(query.trim().toLowerCase())
  );
  const insideNote = current?.type === "note";
  return (
    <dialog
      className="hqfiles"
      ref={ref}
      aria-label="Gestore quaderni"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <strong>{title}</strong>
        <button disabled={busy} onClick={close}>
          Chiudi
        </button>
      </header>
      <section key={mode} ref={viewport}>
        <h2>{headings[mode]}</h2>
        {browsing && (
          <>
            {moving && (
              <p>
                Destinazione per <b>{chosen}</b>
              </p>
            )}
            {path.length > 0 && (
              <nav aria-label="Percorso">
                <button onClick={() => setPath(path.slice(0, -1))}>
                  ← Indietro
                </button>
                <button onClick={() => setPath([])}>Quaderni</button>
                {path.slice(0, -1).map((e, i) => (
                  <button
                    key={e.item.id}
                    onClick={() => setPath(path.slice(0, i + 1))}
                  >
                    › {e.item.title}
                  </button>
                ))}
              </nav>
            )}
            {moving && <p>{pathTitle}</p>}
            {!moving && (
              <div className="filetools">
                {!readOnly && !insideNote && (
                  <button onClick={() => change("folder")}>+ Cartella</button>
                )}
                {!readOnly && <button onClick={() => change("note")}>+ Nota</button>}
                {!readOnly && !insideNote && (
                  <label>
                    Importa
                    <input
                      type="file"
                      aria-label="Importa file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) run(() => read(f));
                      }}
                    />
                  </label>
                )}
                <button className="primary" onClick={() => change("backup")}>
                  Backup diario
                </button>
              </div>
            )}
            <input
              type="search"
              aria-label="Cerca in questa cartella"
              placeholder="Cerca in questa cartella"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {list.length === 0 && (
              <p>
                {query
                  ? "Nessun risultato"
                  : "Nessun elemento in questa posizione"}
              </p>
            )}
            {list.map((e) => (
              <article key={e.item.id}>
                <div className="filerow">
                  <button
                    onClick={() => {
                      if (moving || e.type === "notebook")
                        setPath([...path, e]);
                      else open(e.item.id);
                    }}
                  >
                    {e.type === "notebook" ? (
                      <Folder size={20} />
                    ) : (
                      <Note size={20} />
                    )}
                    <span>{e.item.title || "Senza titolo"}</span>
                    {(e.type === "notebook" || moving) && (
                      <ChevronRight size={18} />
                    )}
                  </button>
                  {!moving && (
                    <button
                      aria-label={"Azioni per " + e.item.title}
                      aria-expanded={selected === e}
                      onClick={() => select(selected === e ? undefined : e)}
                    >
                      •••
                    </button>
                  )}
                </div>
                {!moving && selected === e && (
                  <div className="filetools">
                    {e.type === "notebook" ? (
                      <button
                        onClick={() =>
                          run(async () => {
                            if (!readOnly) return open(await openFolderCover(e.item));
                            const note = await db.notes.note(e.coverId);
                            if (!note) throw Error("La copertina non è ancora disponibile.");
                            open(e.coverId);
                          })
                        }
                      >
                        Copertina
                      </button>
                    ) : (
                      e.hasChildren && (
                        <button onClick={() => setPath([...path, e])}>
                          Sottonote
                        </button>
                      )
                    )}
                    {!readOnly && <button onClick={() => change("rename", e)}>
                      Rinomina
                    </button>}
                    {!readOnly && <button onClick={() => change("move", e)}>Sposta</button>}
                    <button onClick={() => change("backup", e)}>Esporta</button>
                    {!readOnly && <button
                      className="danger"
                      onClick={() => change("delete", e)}
                    >
                      Cestino
                    </button>}
                  </div>
                )}
              </article>
            ))}
          </>
        )}
        {mode === "upload" && (
          <>
            <p>
              Seleziona un backup. Verrà creato e aperto un nuovo quaderno
              .appo, con la struttura del file originale.
            </p>
            <div className="filetools">
              <label>
                Seleziona backup
                <input
                  type="file"
                  aria-label="Seleziona backup"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) run(() => read(f));
                  }}
                />
              </label>
            </div>
          </>
        )}
        {mode !== "list" && mode !== "upload" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(submit);
            }}
          >
            {mode === "delete" && (
              <p>Confermi lo spostamento di «{chosen}» nel cestino?</p>
            )}
            {mode === "import" && (
              <p>
                {countNodes(nodes)} elementi{" "}
                {initialMode === "upload"
                  ? "in un nuovo quaderno .appo. Dopo la conferma, sblocca il diario per aprirlo."
                  : `in una nuova cartella dentro «${pathTitle}».`}{" "}
                Le note esistenti restano invariate.
              </p>
            )}
            {mode === "import" &&
              initialMode === "upload" &&
              username &&
              !importOptions && (
                <button type="button" onClick={() => setImportOptions(true)}>
                  Altre opzioni
                </button>
              )}
            {mode === "import" &&
              initialMode === "upload" &&
              username &&
              importOptions && (
                <label>
                  Salvataggio
                  <select
                    value={importOnline ? "online" : "local"}
                    onChange={(e) =>
                      setImportOnline(e.target.value === "online")
                    }
                  >
                    <option value="online">Online · cifrato</option>
                    <option value="local">Solo locale</option>
                  </select>
                </label>
              )}
            {["folder", "note", "rename", "import"].includes(mode) && (
              <label>
                {initialMode === "upload" && mode === "import"
                  ? "Nome del quaderno"
                  : "Nome"}
                <input
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {mode === "backup" && !ready && (
              <>
                <p>
                  {selected ? chosen : "Tutti i quaderni del diario corrente"} ·
                  Testi e struttura, senza file allegati.
                </p>
                <label>
                  Formato
                  <select
                    value={plain ? "opml" : "appo"}
                    onChange={(e) => {
                      setPlain(e.target.value === "opml");
                      pass("");
                      repeat("");
                    }}
                  >
                    <option value="appo">.appo · Cifrato</option>
                    <option value="opml">.opml · In chiaro</option>
                  </select>
                </label>
                <p>
                  {plain
                    ? "Chiunque abbia il file potrà leggere le note."
                    : "Usa almeno 12 caratteri. Conserva la password del backup per poterlo riaprire."}
                </p>
              </>
            )}
            {(mode === "unlock" || (mode === "backup" && !plain && !ready)) && (
              <label>
                Password del backup
                <input
                  type="password"
                  autoComplete="off"
                  required
                  minLength={mode === "unlock" ? 1 : 12}
                  value={password}
                  onChange={(e) => pass(e.target.value)}
                />
              </label>
            )}
            {mode === "backup" && !plain && !ready && (
              <label>
                Ripeti password
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={check}
                  onChange={(e) => repeat(e.target.value)}
                />
              </label>
            )}
            {ready && <p>{ready.name}</p>}
            <footer>
              <button type="button" disabled={busy} onClick={done}>
                {ready ? "Fine" : "Annulla"}
              </button>
              {ready ? (
                <>
                  <button
                    className="primary"
                    type="button"
                    onClick={() => saveAs(ready)}
                  >
                    Scarica
                  </button>
                  {navigator.canShare?.({ files: [ready] }) && (
                    <button
                      type="button"
                      onClick={() =>
                        run(() => navigator.share({ files: [ready] }))
                      }
                    >
                      Condividi
                    </button>
                  )}
                </>
              ) : (
                <button className="primary" disabled={busy}>
                  {mode === "backup"
                    ? "Prepara file"
                    : mode === "folder" || mode === "note"
                    ? "Crea"
                    : headings[mode]}
                </button>
              )}
            </footer>
          </form>
        )}
      </section>
      {busy && <div role="status">Operazione in corso…</div>}
      {error && <div role="alert">{error}</div>}
    </dialog>
  );
}
