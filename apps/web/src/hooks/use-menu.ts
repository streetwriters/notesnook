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

import { shallow } from "zustand/shallow";
import { MenuItem, PositionOptions } from "@notesnook/ui";
import { ThemeUIStyleObject } from "@theme-ui/css";
import { desktop } from "../common/desktop-bridge";
import { isMac } from "../utils/platform";
import createStore from "../common/store";

type MenuOptions = {
  position?: PositionOptions;
  blocking?: boolean;
  title?: string;
  forceCustom?: boolean;
  sx?: ThemeUIStyleObject;
};
type MenuStore = {
  isOpen: boolean;
  isNative: boolean;
  items: MenuItem[];
  title?: string;
  options: MenuOptions;
  open: (items: MenuItem[], option?: MenuOptions) => void;
  close: () => void;
};

const [useMenuStore] = createStore<MenuStore>((set) => ({
  isOpen: false,
  isNative: false,
  items: [],
  title: undefined,
  options: {
    blocking: false
  },
  open: async (items, options = {}) => {
    if (
      IS_DESKTOP_APP &&
      canShowNativeMenu(items) &&
      isMac() &&
      !options?.forceCustom
    ) {
      const resolvedItems = await resolveMenuItems(items);
      desktop?.integration.showMenu.subscribe(
        {
          menuItems: JSON.parse(JSON.stringify(resolvedItems))
        },
        {
          onData(ids) {
            if (ids.length > 0) findAndCallAction(resolvedItems, ids);
            set({ isOpen: false, isNative: false });
          }
        }
      );
      set({ options, isOpen: true, isNative: true });
    } else {
      set({ isOpen: true, isNative: false, items, options });
    }
  },
  close: () =>
    set({
      isOpen: false,
      isNative: false,
      items: [],
      title: undefined
    })
}));
export { useMenuStore };
export function useMenuTrigger() {
  const isOpen = useMenuStore((store) => store.isOpen);
  const target = useMenuStore((store) => store.options?.position?.target);
  const [open, close] = useMenuStore(
    (store) => [store.open, store.close],
    shallow
  );

  return {
    openMenu: open,
    closeMenu: close,
    isOpen,
    target
  };
}

export const Menu = {
  openMenu: (items: MenuItem[], options: MenuOptions = {}) =>
    useMenuStore.getState().open(items, options),
  closeMenu: () => useMenuStore.getState().close(),
  isOpen: () => useMenuStore.getState().isOpen,
  target: () => useMenuStore.getState().options?.position?.target
};

export function useMenu() {
  const [items, options, isNative] = useMenuStore((store) => [
    store.items,
    store.options,
    store.isNative
  ]);
  return { items, options, isNative };
}

async function resolveMenuItems(items: MenuItem[]): Promise<MenuItem[]> {
  const serialized = [];
  for (const item of items) {
    if (item.type === "lazy-loader")
      serialized.push(...(await resolveMenuItems(await item.items())));
    else if (item.type === "button") {
      if (item.menu) item.menu.items = await resolveMenuItems(item.menu.items);
      serialized.push(item);
    } else serialized.push(item);
  }
  return serialized;
}

function findAndCallAction(items: MenuItem[], ids: string[]) {
  let _items: MenuItem[] = items;
  const actionId = ids.at(-1);
  for (const id of ids) {
    const item = _items.find((item) => item.key === id);
    if (!item || item?.type !== "button") continue;
    if (id === actionId) {
      item?.onClick?.();
    } else {
      _items = item.menu?.items || [];
    }
  }
}

function canShowNativeMenu(items: MenuItem[]) {
  if (IS_TESTING) return false;
  return items.every((item) => item.type !== "popup");
}
