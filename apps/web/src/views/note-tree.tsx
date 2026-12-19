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

import { Note as NoteType } from "@notesnook/core";
import { MenuItem } from "@notesnook/ui";
import { Box, Button, Flex, Input, Text } from "@theme-ui/components";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../common/db";
import { debounce } from "@notesnook/common";
import {
  TreeEntry,
  createAppoProject,
  TreeItemType,
  TreeParent,
  createFolderIn,
  createNoteIn,
  getParent,
  getTreeChildren,
  openFolderCover,
  moveInTree,
  refreshStores,
  trashNoteBranch
} from "../common/note-tree";
import { treeStrings } from "../common/tree-strings";
import {
  PasswordNeededError,
  countNodes,
  exportTreeAsOpml,
  importNodes,
  readAppotreeFile
} from "../common/appotree-io";
import { showFilePicker, readFile } from "../utils/file-picker";
import { useStore as useOnlineSyncStore } from "../stores/online-sync-store";
import { openTodayEntry } from "../common/journal";
import {
  TreeNode,
  VirtualizedTree,
  VirtualizedTreeHandle
} from "../components/virtualized-tree";
import { SidebarScroller } from "../components/sidebar-scroller";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  DragHandle,
  Folder,
  FolderPlus,
  Note,
  NotePlus
} from "../components/icons";
import { useEditorStore } from "../stores/editor-store";
import { useStore as useNoteStore } from "../stores/note-store";
import { useStore as useNotebookStore } from "../stores/notebook-store";
import { Menu } from "../hooks/use-menu";
import { noteMenuItems } from "../components/note";
import { notebookMenuItems } from "../components/notebook";
import { PromptDialog } from "../dialogs/prompt";
import { showToast } from "../utils/toast";

const DRAG_TYPE = "application/x-appo-tree";
const ROW_HEIGHT = 30;

type DragPayload = { type: TreeItemType; id: string };

export function NoteTree(props: {
  /** Called after a note opens, e.g. to close the sidebar overlay. */
  onNoteOpened?: () => void;
}) {
  const s = treeStrings();
  const onNoteOpened = useRef(props.onNoteOpened);
  onNoteOpened.current = props.onNoteOpened;
  const opened = useCallback(() => onNoteOpened.current?.(), []);
  const treeRef = useRef<VirtualizedTreeHandle<TreeEntry>>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NoteType[]>();
  const [isEmpty, setIsEmpty] = useState(false);
  const notes = useNoteStore((store) => store.notes);
  const notebooks = useNotebookStore((store) => store.notebooks);

  const refresh = useCallback(
    (expandIds?: string[]) => treeRef.current?.refresh(expandIds),
    []
  );

  // Any change to notes or folders (editor, trash, sync) redraws the tree.
  useEffect(() => {
    refresh();
  }, [notes, notebooks, refresh]);

  useEffect(() => {
    useNotebookStore.getState().refresh();
  }, []);

  const runSearch = useRef(
    debounce(async (text: string) => {
      if (!text) return setResults(undefined);
      setResults(await db.lookup.notes(text).items(100));
    }, 250)
  ).current;

  async function addNote(parent: TreeParent) {
    const title = await PromptDialog.show({ title: s.noteTitle });
    if (title === undefined) return;
    try {
      const id = await createNoteIn(parent, title.trim() || s.untitled);
      await useEditorStore.getState().openSession(id);
      opened();
      refresh(parent.type === "root" ? [] : [parent.id]);
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  async function addAppo(parent: TreeParent) {
    const name = await PromptDialog.show({
      title: s.appoTitle,
      description: s.appoDescription
    });
    if (!name?.trim()) return;
    try {
      const id = await createAppoProject(
        parent,
        s.appoPrefix + name.trim(),
        s.appoTemplate
      );
      await useEditorStore.getState().openSession(id);
      opened();
      refresh(parent.type === "root" ? [id] : [parent.id, id]);
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  async function importFromAppotree() {
    const [file] = await showFilePicker({
      acceptedFileTypes: ".json,.opml,.xml,application/json,text/xml"
    });
    if (!file) return;
    try {
      const nodes = await readAppotreeFile(
        file.name,
        await readFile(file),
        () => PromptDialog.show({ title: s.importPassword, password: true })
      );
      const date = new Date().toLocaleDateString();
      const folderId = await importNodes(
        nodes,
        `${s.importedFolder} · ${date}`
      );
      refresh([folderId]);
      showToast("success", `${countNodes(nodes)} ${s.imported}`);
    } catch (e) {
      if (e instanceof PasswordNeededError) return;
      showToast("error", `${s.importFailed}: ${(e as Error).message}`);
    }
  }

  function openMoreMenu() {
    Menu.openMenu([
      {
        type: "button",
        key: "tree-import-appotree",
        title: s.importAppotree,
        onClick: () => importFromAppotree()
      },
      {
        type: "button",
        key: "tree-export-opml",
        title: s.exportOpml,
        onClick: () =>
          exportTreeAsOpml(
            useOnlineSyncStore.getState().journalName || "Appojournal"
          ).catch((e) => showToast("error", (e as Error).message))
      }
    ]);
  }

  async function addFolder(parent: TreeParent) {
    const title = await PromptDialog.show({ title: s.folderTitle });
    if (!title?.trim()) return;
    try {
      await createFolderIn(parent, title.trim());
      refresh(parent.type === "root" ? [] : [parent.id]);
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  async function move(item: DragPayload, target: TreeParent) {
    if (item.type === "notebook" && target.type === "note") {
      showToast("error", s.cantMove);
      return;
    }
    const moved = await moveInTree(item, target);
    if (!moved) showToast("error", s.cantMoveInside);
    // Show the moved item in its new place.
    refresh(target.type === "root" ? [] : [target.id]);
  }

  return (
    <Flex
      id="note-tree"
      sx={{ flex: 1, flexDirection: "column", minHeight: 0 }}
      data-test-id="note-tree"
    >
      <Flex sx={{ gap: 1, px: 1, pb: 1, flexWrap: "wrap" }}>
        <Button
          variant="accent"
          data-test-id="tree-today"
          sx={{ display: "flex", alignItems: "center", gap: 1, py: 1 }}
          onClick={() =>
            openTodayEntry(new Date(), { showList: false })
              .then(({ notebookId }) => {
                opened();
                refresh([notebookId]);
              })
              .catch((e) => showToast("error", (e as Error).message))
          }
        >
          <Calendar size={14} color="accentForeground" />
          {s.today}
        </Button>
        <Button
          variant="secondary"
          data-test-id="tree-add-note"
          sx={{ display: "flex", alignItems: "center", gap: 1, py: 1 }}
          onClick={() => addNote({ type: "root" })}
        >
          <NotePlus size={14} />+ {s.newNote}
        </Button>
        <Button
          variant="secondary"
          data-test-id="tree-add-folder"
          sx={{ display: "flex", alignItems: "center", gap: 1, py: 1 }}
          onClick={() => addFolder({ type: "root" })}
        >
          <FolderPlus size={14} />+ {s.newFolder}
        </Button>
        <Button
          variant="secondary"
          data-test-id="tree-add-appo"
          title={s.appoTitle}
          sx={{
            py: 1,
            fontWeight: "bold",
            color: "accent",
            border: "1px solid var(--accent)"
          }}
          onClick={() => addAppo({ type: "root" })}
        >
          + {s.appo}
        </Button>
        <Button
          variant="secondary"
          data-test-id="tree-more"
          title={s.more}
          sx={{ py: 1, px: 2 }}
          onClick={openMoreMenu}
        >
          •••
        </Button>
      </Flex>
      <Input
        variant="clean"
        data-test-id="tree-search"
        placeholder={s.search}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          runSearch(e.target.value.trim());
        }}
        sx={{
          mx: 1,
          mb: 1,
          width: "auto",
          border: "1px solid var(--border)",
          borderRadius: "default"
        }}
      />
      {results ? (
        <Box sx={{ overflowY: "auto", flex: 1, px: 1 }}>
          {results.length === 0 ? (
            <Text variant="body" sx={{ color: "paragraph-secondary", m: 1 }}>
              {s.noResults}
            </Text>
          ) : (
            results.map((note) => (
              <SearchRow key={note.id} note={note} onOpened={opened} />
            ))
          )}
        </Box>
      ) : (
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column"
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
          }}
          onDrop={(e) => {
            // Dropped on empty space below the rows: top level.
            const data = readDrag(e.dataTransfer);
            if (!data) return;
            e.preventDefault();
            move(data, { type: "root" });
          }}
        >
          {isEmpty ? (
            <Text variant="body" sx={{ color: "paragraph-secondary", m: 2 }}>
              {s.empty}
            </Text>
          ) : null}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              flexDirection: "column",
              display: isEmpty ? "none" : "flex"
            }}
          >
            <VirtualizedTree<TreeEntry>
              testId="note-tree-list"
              rootId="appo-tree-root"
              itemHeight={ROW_HEIGHT}
              treeRef={treeRef}
              saveKey="appo-tree"
              getChildNodes={async (parent) => {
                const entries = await getTreeChildren(
                  parent.depth === -1
                    ? { type: "root" }
                    : { type: parent.data.type, id: parent.id }
                );
                if (parent.depth === -1) setIsEmpty(entries.length === 0);
                return entries.map((entry) => ({
                  id: entry.item.id,
                  parentId: parent.id,
                  depth: parent.depth + 1,
                  hasChildren: entry.hasChildren,
                  data: entry
                }));
              }}
              renderItem={({ item, expanded, expand, collapse }) => (
                <TreeRow
                  key={item.id}
                  node={item}
                  expanded={expanded}
                  expand={expand}
                  collapse={collapse}
                  onMove={move}
                  onAddNote={addNote}
                  onAddFolder={addFolder}
                  onAddAppo={addAppo}
                  onOpened={opened}
                  refresh={refresh}
                />
              )}
              Scroller={SidebarScroller}
            />
          </Box>
        </Box>
      )}
      <Text
        variant="subBody"
        sx={{
          px: 2,
          py: 1,
          borderTop: "1px solid var(--separator)",
          color: "paragraph-secondary"
        }}
      >
        {s.hint}
      </Text>
    </Flex>
  );
}

/** Opens a note in the editor and says so if that fails. */
function openNote(id: string) {
  useEditorStore
    .getState()
    .openSession(id)
    .catch((e) => showToast("error", (e as Error).message || String(e)));
}

function readDrag(dataTransfer: DataTransfer): DragPayload | undefined {
  try {
    const raw = dataTransfer.getData(DRAG_TYPE);
    return raw ? (JSON.parse(raw) as DragPayload) : undefined;
  } catch {
    return undefined;
  }
}

function SearchRow({
  note,
  onOpened
}: {
  note: NoteType;
  onOpened: () => void;
}) {
  const isOpen = useEditorStore((store) => store.isNoteOpen(note.id));
  return (
    <Flex
      role="button"
      tabIndex={0}
      onClick={() => {
        // Close the sidebar overlay at once; the note loads behind it.
        onOpened();
        openNote(note.id);
      }}
      sx={{
        alignItems: "center",
        gap: 1,
        px: 1,
        height: ROW_HEIGHT,
        borderRadius: "default",
        cursor: "pointer",
        bg: isOpen ? "background-selected" : "transparent",
        ":hover": { bg: "hover" }
      }}
    >
      <Note size={14} />
      <Text
        variant="body"
        sx={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap"
        }}
      >
        {note.title}
      </Text>
    </Flex>
  );
}

type TreeRowProps = {
  node: TreeNode<TreeEntry>;
  expanded: boolean;
  expand: () => void;
  collapse: () => void;
  onMove: (item: DragPayload, target: TreeParent) => Promise<void>;
  onAddNote: (parent: TreeParent) => Promise<void>;
  onAddFolder: (parent: TreeParent) => Promise<void>;
  onAddAppo: (parent: TreeParent) => Promise<void>;
  onOpened: () => void;
  refresh: () => void;
};

function TreeRow(props: TreeRowProps) {
  const { node, expanded, expand, collapse, onMove, refresh } = props;
  const s = treeStrings();
  const entry = node.data;
  const isNote = entry.type === "note";
  const isOpen = useEditorStore((store) =>
    store.isNoteOpen(entry.type === "note" ? entry.item.id : entry.coverId)
  );
  const [dropTarget, setDropTarget] = useState(false);
  const self: DragPayload = { type: entry.type, id: entry.item.id };
  const asParent: TreeParent = { type: entry.type, id: entry.item.id };

  function open() {
    // Close the sidebar overlay at once; the note loads behind it.
    props.onOpened();
    if (entry.type === "note") {
      openNote(entry.item.id);
    } else {
      // A folder has its own text too, like every Appotree node.
      if (!expanded) expand();
      openFolderCover(entry.item)
        .then((id) => openNote(id))
        .catch((e) => showToast("error", (e as Error).message));
    }
  }

  async function indent() {
    // Under the sibling just above, like Appotree's Tab.
    const row = document.querySelector<HTMLElement>(
      `[data-tree-id="${entry.item.id}"]`
    );
    const rows = Array.from(
      document.querySelectorAll<HTMLElement>("[data-tree-id]")
    );
    const index = row ? rows.indexOf(row) : -1;
    for (let i = index - 1; i >= 0; i--) {
      const depth = Number(rows[i].dataset.treeDepth);
      if (depth < node.depth) return;
      if (depth === node.depth) {
        await onMove(self, {
          type: rows[i].dataset.treeType as TreeItemType,
          id: rows[i].dataset.treeId!
        });
        return;
      }
    }
  }

  async function outdent() {
    const parent = await getParent(entry.type, entry.item.id);
    if (parent.type === "root") return;
    await onMove(self, await getParent(parent.type, parent.id));
  }

  async function openMenu() {
    // Same as Tab / Shift+Tab, for touch screens without a keyboard.
    const levels: MenuItem[] = [
      {
        type: "button",
        key: "tree-indent",
        title: s.indent,
        onClick: () => indent()
      },
      {
        type: "button",
        key: "tree-outdent",
        title: s.outdent,
        onClick: () => outdent()
      }
    ];
    const own: MenuItem[] = isNote
      ? [
          {
            type: "button",
            key: "tree-add-subnote",
            title: s.newSubNote,
            icon: NotePlus.path,
            onClick: () => props.onAddNote(asParent)
          },
          {
            type: "button",
            key: "tree-rename",
            title: s.rename,
            onClick: async () => {
              const title = await PromptDialog.show({
                title: s.renameTitle,
                defaultValue: entry.item.title
              });
              if (!title?.trim() || title === entry.item.title) return;
              await db.notes.add({ id: entry.item.id, title: title.trim() });
              await refreshStores();
            }
          },
          {
            type: "button",
            key: "tree-move-top",
            title: s.moveToTop,
            onClick: () => onMove(self, { type: "root" })
          },
          ...(entry.hasChildren
            ? ([
                {
                  type: "button",
                  key: "tree-trash-branch",
                  title: s.deleteBranch,
                  variant: "dangerous",
                  onClick: async () => {
                    await trashNoteBranch(entry.item.id);
                    refresh();
                  }
                }
              ] as MenuItem[])
            : []),
          { type: "separator", key: "tree-sep" }
        ]
      : [
          {
            type: "button",
            key: "tree-add-note-in",
            title: s.newSubNote,
            icon: NotePlus.path,
            onClick: () => props.onAddNote(asParent)
          },
          {
            type: "button",
            key: "tree-add-appo-in",
            title: s.appoTitle,
            onClick: () => props.onAddAppo(asParent)
          },
          {
            type: "button",
            key: "tree-add-folder-in",
            title: s.newSubFolder,
            icon: FolderPlus.path,
            onClick: () => props.onAddFolder(asParent)
          },
          {
            type: "button",
            key: "tree-move-top",
            title: s.moveToTop,
            onClick: () => onMove(self, { type: "root" })
          },
          { type: "separator", key: "tree-sep" }
        ];
    const rest =
      entry.type === "note"
        ? await noteMenuItems(entry.item, [entry.item.id])
        : await notebookMenuItems(entry.item, [entry.item.id], {
            refresh,
            isRoot: node.depth === 0
          });
    Menu.openMenu([...own.slice(0, -1), ...levels, ...own.slice(-1), ...rest]);
  }

  return (
    <Flex
      data-tree-id={entry.item.id}
      data-tree-type={entry.type}
      data-tree-depth={node.depth}
      data-test-id={`tree-item-${entry.item.title}`}
      id={`id_${entry.item.id}`}
      tabIndex={-1}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.stopPropagation();
        setDropTarget(true);
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(e) => {
        setDropTarget(false);
        const data = readDrag(e.dataTransfer);
        if (!data) return;
        e.preventDefault();
        e.stopPropagation();
        if (data.id === entry.item.id) return;
        onMove(data, asParent);
      }}
      onClick={open}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openMenu();
      }}
      onKeyDown={(e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          e.stopPropagation();
          e.shiftKey ? outdent() : indent();
        } else if (e.key === "ArrowRight" && entry.hasChildren) {
          e.stopPropagation();
          expand();
        } else if (e.key === "ArrowLeft" && expanded) {
          e.stopPropagation();
          collapse();
        }
      }}
      sx={{
        alignItems: "center",
        gap: 1,
        height: ROW_HEIGHT - 2,
        mb: "2px",
        pr: 1,
        pl: `${6 + node.depth * 16}px`,
        mx: 1,
        borderRadius: "default",
        cursor: "pointer",
        bg: isOpen ? "background-selected" : "transparent",
        outline: dropTarget ? "2px solid var(--accent)" : "none",
        outlineOffset: -2,
        ":hover": { bg: isOpen ? "background-selected" : "hover" },
        ":hover .tree-handle": { opacity: 1 },
        ":focus-visible": { outline: "2px solid var(--accent)" }
      }}
    >
      <Box
        sx={{ width: 16, flexShrink: 0, display: "flex" }}
        onClick={(e) => {
          if (!entry.hasChildren) return;
          e.stopPropagation();
          expanded ? collapse() : expand();
        }}
      >
        {entry.hasChildren ? (
          expanded ? (
            <ChevronDown size={16} />
          ) : (
            <ChevronRight size={16} />
          )
        ) : null}
      </Box>
      {isNote ? (
        <Note size={14} color={isOpen ? "icon-selected" : "icon"} />
      ) : (
        <Folder size={14} color={isOpen ? "icon-selected" : "icon"} />
      )}
      <Text
        variant="body"
        sx={{
          flex: 1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontWeight: isNote ? "body" : "bold",
          color: isOpen ? "paragraph-selected" : "paragraph"
        }}
      >
        {entry.item.title || s.untitled}
      </Text>
      {!isNote && entry.count > 0 ? (
        <Text variant="subBody" sx={{ color: "paragraph-secondary" }}>
          {entry.count}
        </Text>
      ) : null}
      <Box
        className="tree-handle"
        title="⠿"
        // Only the handle drags, as in Appotree: a click on the row always
        // opens the note, even if the pointer moves a little.
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(self));
        }}
        sx={{ opacity: 0.35, display: "flex", cursor: "grab" }}
        onClick={(e) => {
          e.stopPropagation();
          openMenu();
        }}
      >
        <DragHandle size={14} />
      </Box>
    </Flex>
  );
}
