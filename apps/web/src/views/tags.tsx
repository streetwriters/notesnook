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

import ListContainer from "../components/list-container";
import { useStore, store } from "../stores/tag-store";
import { SidebarPlaceholder } from "../components/placeholders";
import { db } from "../common/db";
import { ListLoader } from "../components/loaders/list-loader";
import { Flex, Input } from "@theme-ui/components";
import { useEffect, useRef, useState } from "react";
import { debounce } from "@notesnook/common";
import { Tag, VirtualizedGrouping } from "@notesnook/core";
import { SidebarScroller } from "../components/sidebar-scroller";
import { strings } from "@notesnook/intl";
import { Funnel } from "../components/icons";

function Tags() {
  const tags = useStore((store) => store.tags);
  const refresh = useStore((store) => store.refresh);
  const [filteredTags, setFilteredTags] = useState<VirtualizedGrouping<Tag>>();
  const inputRef = useRef<HTMLInputElement>(null);
  const items = filteredTags || tags;

  useEffect(() => {
    store.refresh();
  }, []);

  useEffect(() => {
    const query = inputRef.current?.value.trim();
    if (!query) return;

    (async () => {
      setFilteredTags(await db.lookup.tags(query).sorted());
    })();
  }, [tags]);

  if (!items) return <ListLoader />;
  return (
    <Flex
      variant="columnFill"
      id="tags"
      sx={{
        flex: 1,
        mt: "spacing4"
      }}
    >
      <ListContainer
        type="tags"
        refresh={refresh}
        items={items}
        placeholder={<SidebarPlaceholder variant="tags" />}
        sx={{
          "[data-item-index]": { pb: "spacing2" },
          ".list-container-placeholder": {
            flex: 1,
            alignItems: "center",
            justifyContent: "center"
          }
        }}
        header={<></>}
        Scroller={SidebarScroller}
      />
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
          placeholder={strings.filterTags()}
          sx={{
            flex: 1,
            minWidth: 0,
            p: 0,
            borderRadius: 0,
            fontSize: "body",
            color: "paragraph",
            bg: "transparent",
            "::placeholder": { color: "paragraph" }
          }}
          onChange={debounce(async (e) => {
            const query = e.target.value.trim();
            setFilteredTags(
              query ? await db.lookup.tags(query).sorted() : undefined
            );
          }, 300)}
        />
        <Funnel size={13} color="icon-secondary" />
      </Flex>
    </Flex>
  );
}

export default Tags;
