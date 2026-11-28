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

import { useEffect, useRef, useState } from "react";
import type {
  Notebook as NotebookType,
  VirtualizedGrouping
} from "@notesnook/core";
import { debounce } from "@notesnook/common";
import { strings } from "@notesnook/intl";
import { Box, Flex, Input } from "@notesnook/ui-kit";
import { environment } from "@platform";
import type { Theme } from "@notesnook/theme";
import { db } from "../common/db";
import { store, useStore } from "../stores/notebook-store";
import { useStore as useSelectionStore } from "../stores/selection-store";
import { Notebook } from "../components/notebook";
import {
  VirtualizedTree,
  type TreeNode,
  type VirtualizedTreeHandle
} from "../components/virtualized-tree";
import { ListLoader } from "../components/loaders/list-loader";
import { SidebarPlaceholder } from "../components/placeholders";
import { Funnel } from "../components/icons";
import { SidebarScroller } from "../components/sidebar-scroller";

export function Notebooks() {
  const roots = useStore((store) => store.notebooks);
  const [filteredNotebooks, setFilteredNotebooks] =
    useState<VirtualizedGrouping<NotebookType>>();
  const inputRef = useRef<HTMLInputElement>(null);
  const treeRef =
    useRef<
      VirtualizedTreeHandle<{ notebook: NotebookType; totalNotes: number }>
    >(null);
  const setSelectedItems = useSelectionStore((store) => store.setSelectedItems);
  const isSelected = useSelectionStore((store) => store.isSelected);
  const selectItem = useSelectionStore((store) => store.selectItem);
  const deselectItem = useSelectionStore((store) => store.deselectItem);
  const toggleSelection = useSelectionStore(
    (store) => store.toggleSelectionMode
  );
  const notebooks = filteredNotebooks || roots;

  useEffect(() => {
    store.get().refresh();
  }, []);

  useEffect(() => {
    treeRef.current?.resetAndRefresh();
  }, [filteredNotebooks]);

  useEffect(() => {
    treeRef.current?.refresh();

    const query = inputRef.current?.value.trim();
    if (!query) return;

    (async () => {
      setFilteredNotebooks(await db.lookup.notebooks(query).sorted());
    })();
  }, [roots]);

  return (
    <>
      <Box
        id="notebooks"
        sx={{
          flex: 1,
          mt: "spacing4",
          // web pads inside the list's viewport so the scrollbar sits at the
          // edge; desktop's sx has no descendant selectors
          ...(environment.platform === "web"
            ? {
                '[data-viewport-type="element"]': {
                  px: "spacing4",
                  width: (t: unknown) =>
                    `calc(100% - ${2 * (t as Theme).space.spacing4}px) !important`
                }
              }
            : { px: "spacing4" })
        }}
      >
        {!notebooks ? (
          <ListLoader />
        ) : notebooks.length == 0 ? (
          <Flex
            sx={{
              justifyContent: "center",
              alignItems: "center",
              height: "100%"
            }}
            data-test-id="list-placeholder"
          >
            <SidebarPlaceholder variant="notebooks" />
          </Flex>
        ) : (
          <VirtualizedTree
            testId="notebooks-list"
            rootId={"root"}
            itemHeight={33}
            treeRef={treeRef}
            deselectAll={() => toggleSelection(false)}
            bulkSelect={setSelectedItems}
            isSelected={isSelected}
            onDeselect={deselectItem}
            onSelect={selectItem}
            saveKey="notebook-tree"
            getChildNodes={async (parent) => {
              const nodes: TreeNode<{
                notebook: NotebookType;
                totalNotes: number;
              }>[] = [];
              const grouping =
                parent.id === "root"
                  ? notebooks
                  : await db.relations
                    .from({ type: "notebook", id: parent.id }, "notebook")
                    .selector.sorted(
                      db.settings.getGroupOptions("notebooks")
                    );
              for (let i = 0; i < grouping.length; ++i) {
                const notebook = await grouping.item(i);
                if (!notebook.item) continue;
                nodes.push({
                  data: { notebook: notebook.item, totalNotes: 0 },
                  depth: parent.depth + 1,
                  hasChildren: false,
                  id: notebook.item.id,
                  parentId: parent.id
                });
              }
              const allRelations = await db.relations
                .from({ type: "notebook", ids: nodes.map((n) => n.id) }, [
                  "notebook",
                  "note"
                ])
                .get();
              for (const node of nodes) {
                node.hasChildren = allRelations.some(
                  (nb) => nb.fromId === node.id && nb.toType === "notebook"
                );
                node.data.totalNotes = allRelations.filter(
                  (nb) => nb.fromId === node.id && nb.toType === "note"
                ).length;
              }
              return nodes;
            }}
            renderItem={({ collapse, expand, expanded, index, item: node }) => (
              <Notebook
                key={node.id}
                depth={node.depth}
                isExpandable={node.hasChildren}
                item={node.data.notebook}
                isExpanded={expanded}
                totalNotes={node.data.totalNotes}
                refresh={async () => {
                  const notebook = await db.notebooks.notebook(node.id);
                  const totalNotes = await db.relations
                    .from(node.data.notebook, "note")
                    .count();
                  treeRef.current?.refreshItem(
                    index,
                    notebook ? { notebook, totalNotes } : undefined,
                    { expand: true }
                  );
                }}
                collapse={collapse}
                expand={expand}
              />
            )}
            Scroller={SidebarScroller}
          />
        )}
      </Box>
      <Flex
        sx={{
          alignItems: "center",
          borderTop: "1px solid var(--separator)",
          mx: "spacing4",
          pt: "spacing4"
        }}
      >
        <Input
          ref={inputRef}
          variant="clean"
          placeholder={strings.filterNotebooks()}
          sx={{
            flex: 1,
            minWidth: 0,
            p: 0,
            fontSize: "xs",
            color: "paragraph"
          }}
          onChange={debounce(async (e) => {
            const query = e.target.value.trim();
            setFilteredNotebooks(
              await (query ? db.lookup.notebooks(query).sorted() : undefined)
            );
          }, 300)}
        />
        <Funnel size={13} color="icon-secondary" />
      </Flex>
    </>
  );
}
