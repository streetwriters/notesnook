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

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, Flex, Image, Text } from "@theme-ui/components";
import {
  Trash,
  Archive,
  Bell,
  BookOpen,
  FileText,
  Home,
  Notebook as NotebookIcon,
  Tag as TagIcon,
  Star,
  Settings,
  Notebook2,
  Tag2,
  Topic,
  DarkMode,
  LightMode,
  Login,
  Circle,
  Icon,
  User,
  Pro,
  Documentation,
  Logout,
  Reset,
  Rename,
  ExpandSidebar,
  HamburgerMenu,
  Plus,
  SortBy,
  InternalLink,
  ClearTrash,
  Sliders,
  ArrowCounterClockwise,
  PencilSimple,
  Backspace,
  LinkHorizontal,
  Ellipse,
  MoonStars,
  GearSix,
  SignOut,
  Question,
  SignIn,
  LinkBreak,
  UserProfileIcon,
  BoxArrowDown
} from "../icons";
import { SortableNavigationItem } from "./navigation-item";
import {
  getCurrentPath,
  hardNavigate,
  hashNavigate,
  navigate,
  NavigationEvents
} from "../../navigation";
import { db } from "../../common/db";
import { isMobile } from "../../hooks/use-mobile";
import { useStore as useAppStore } from "../../stores/app-store";
import { useStore as useUserStore } from "../../stores/user-store";
import { useStore as useThemeStore } from "../../stores/theme-store";
import { useStore as useSettingStore } from "../../stores/setting-store";
import { useStore as useNoteStore } from "../../stores/note-store";
import { useStore as useReminderStore } from "../../stores/reminder-store";
import { useStore as useMonographStore } from "../../stores/monograph-store";
import { useStore as useTrashStore } from "../../stores/trash-store";
import { useStore as useSearchStore } from "../../stores/search-store";
import { useEditorStore } from "../../stores/editor-store";
import useLocation from "../../hooks/use-location";
import { FlexScrollContainer } from "../scroll-container";
import { ScopedThemeProvider } from "../theme-provider";
import {
  closestCenter,
  DndContext,
  useSensor,
  useSensors,
  KeyboardSensor,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { usePersistentState } from "../../hooks/use-persistent-state";
import { MenuItem } from "@notesnook/ui";
import { Color, createInternalLink, Notebook, Tag } from "@notesnook/core";
import { handleDrop } from "../../common/drop-handler";
import { Menu, useMenuStore } from "../../hooks/use-menu";
import { RenameColorDialog } from "../../dialogs/item-dialog";
import { ConfirmDialog } from "../../dialogs/confirm";
import { showToast } from "../../utils/toast";
import { strings } from "@notesnook/intl";
import Tags from "../../views/tags";
import { Notebooks } from "../../views/notebooks";
import { UserProfile } from "../../dialogs/settings/components/user-profile";
import {
  checkFeature,
  createSetDefaultHomepageMenuItem,
  logout,
  withFeatureCheck
} from "../../common";
import { TabItem } from "./tab-item";
import { Freeze } from "react-freeze";
import { CREATE_BUTTON_MAP } from "../../common";
import { useStore as useNotebookStore } from "../../stores/notebook-store";
import { useStore as useTagStore } from "../../stores/tag-store";
import { showSortMenu } from "../group-header";
import { BuyDialog } from "../../dialogs/buy-dialog";
import {
  FeatureResult,
  isFeatureAvailable,
  useIsFeatureAvailable
} from "@notesnook/common";
import { isUserSubscribed } from "../../hooks/use-is-user-premium";
import { shouldShowWrapped } from "../../utils/should-show-wrapped";
import { writeToClipboard } from "../../utils/clipboard";

type Route = {
  id: "notes" | "favorites" | "reminders" | "monographs" | "trash" | "archive";
  title: string;
  path: string;
  icon: Icon;
  tag?: string;
  loginRequired?: boolean;
};

const routes: Route[] = [
  {
    id: "notes",
    title: strings.routes.Notes(),
    path: "/notes",
    icon: FileText
  },
  {
    id: "favorites",
    title: strings.routes.Favorites(),
    path: "/favorites",
    icon: Star
  },
  {
    id: "reminders",
    title: strings.routes.Reminders(),
    path: "/reminders",
    icon: Bell
  },
  {
    id: "monographs",
    title: strings.routes.Monographs(),
    path: "/monographs",
    icon: BookOpen,
    loginRequired: true
  },
  {
    id: "archive",
    title: strings.archive(),
    path: "/archive",
    icon: BoxArrowDown
  },
  {
    id: "trash",
    title: strings.routes.Trash(),
    path: "/trash",
    icon: Trash
  }
];

const settings = {
  id: "settings",
  title: strings.routes.Settings(),
  path: "/settings",
  icon: Settings
} as const;

export type NavigationTabItem = {
  id: "home" | "notebooks" | "tags";
  icon: Icon;
  title: string;
  actions: {
    id: string;
    title: string;
    icon: Icon;
    onClick: () => void;
  }[];
};

const tabs: NavigationTabItem[] = [
  {
    id: "home",
    icon: Home,
    title: strings.routes.Home(),
    actions: []
  },
  {
    id: "notebooks",
    icon: NotebookIcon,
    title: strings.routes.Notebooks(),
    actions: [
      {
        id: "notebooks-sort-button",
        title: strings.sortBy(),
        icon: Sliders,
        onClick: () =>
          showSortMenu("notebooks", () => useNotebookStore.getState().refresh())
      },
      {
        id: "create-notebook-button",
        title: CREATE_BUTTON_MAP.notebooks.title,
        icon: Plus,
        onClick: CREATE_BUTTON_MAP.notebooks.onClick
      }
    ]
  },
  {
    id: "tags",
    icon: TagIcon,
    title: strings.routes.Tags(),
    actions: [
      {
        id: "tags-sort-button",
        title: strings.sortBy(),
        icon: Sliders,
        onClick: () =>
          showSortMenu("tags", () => useTagStore.getState().refresh())
      },
      {
        id: "create-tag-button",
        title: CREATE_BUTTON_MAP.tags.title,
        icon: Plus,
        onClick: CREATE_BUTTON_MAP.tags.onClick
      }
    ]
  }
] as const;

function NavigationMenu({
  onExpand,
  canExpand
}: {
  onExpand?: () => void;
  canExpand: boolean;
}) {
  const isFocusMode = useAppStore((store) => store.isFocusMode);
  const navigationTab = useAppStore((store) => store.navigationTab);
  const setNavigationTab = useAppStore((store) => store.setNavigationTab);
  const isNavPaneCollapsed = useAppStore((store) => store.isNavPaneCollapsed);
  const [expanded, setExpanded] = useState(false);
  const isCollapsed = isNavPaneCollapsed && !expanded;
  const mouseHoverTimeout = useRef(0);
  const currentTab = tabs.find((tab) => tab.id === navigationTab) || tabs[0];

  useEffect(() => {
    if (isNavPaneCollapsed) setExpanded(false);
  }, [isNavPaneCollapsed]);

  useEffect(() => {
    function onNavigate() {
      // collapse navigation menu on navigate e.g. when navigating to a notebook
      // or a tag
      if (!useAppStore.getState().isNavPaneCollapsed) return;
      setExpanded(false);
    }
    const event = NavigationEvents.subscribe("onNavigate", onNavigate);
    return () => {
      event.unsubscribe();
    };
  }, []);

  return (
    <ScopedThemeProvider
      scope="navigationMenu"
      sx={{
        display: isFocusMode ? "none" : "flex",
        zIndex: 1,
        position: "relative",
        flex: 1,
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
        bg: "background",
        borderRight: "1px solid var(--separator)",
        py: "spacing4",
        transition: "width 0.1s ease-in",
        width: isNavPaneCollapsed ? (expanded ? 250 : 45) : "100%"
      }}
      onMouseEnter={() => {
        clearTimeout(mouseHoverTimeout.current);
      }}
      onMouseLeave={function onMouseLeave() {
        clearTimeout(mouseHoverTimeout.current);
        if (!isNavPaneCollapsed) return;
        mouseHoverTimeout.current = setTimeout(() => {
          if (!isNavPaneCollapsed) return;

          // special case to handle when menu is open, we don't want to collapse the nav pane until the menu is closed
          if (Menu.isOpen()) {
            const unsubscribe = useMenuStore.subscribe(
              (s) => s.isOpen,
              (isOpen) => {
                if (!isOpen) {
                  unsubscribe();
                  onMouseLeave();
                }
              }
            );
            return;
          }

          setExpanded(false);
        }, 500) as unknown as number;
      }}
    >
      {isCollapsed ? (
        <Flex
          sx={{
            justifyContent: "center",
            alignItems: "center",
            mb: "spacing4",
            px: "spacing4"
          }}
        >
          <svg
            style={{
              width: 24,
              height: 24
            }}
          >
            <use href="#full-logo" />
          </svg>
        </Flex>
      ) : (
        <Flex
          sx={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            mb: "spacing4",
            px: "spacing4"
          }}
        >
          <Flex
            className="navigation-menu-header"
            sx={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: "8px"
            }}
          >
            <svg
              style={{
                width: 25,
                height: 25
              }}
            >
              <use href="#full-logo" />
            </svg>

            <Text
              sx={{
                color: "heading",
                fontSize: "20px",
                fontWeight: 600
              }}
            >
              Notesnook
            </Text>
          </Flex>
          <Flex sx={{ gap: "small", alignItems: "center" }}>
            {isNavPaneCollapsed ? (
              <Button
                variant="secondary"
                sx={{ p: 1, bg: "transparent" }}
                onClick={onExpand}
                title={strings.expandSidebar()}
                disabled={!canExpand}
              >
                <ExpandSidebar size={13} color="icon" />
              </Button>
            ) : null}
            <NavigationDropdown />
          </Flex>
        </Flex>
      )}
      <Flex sx={{ flexDirection: "column", px: "spacing4" }}>
        <Box bg="separator" sx={{ width: "100%", height: "1px" }} />
        <Flex
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            my: "spacing3"
          }}
        >
          <Flex
            sx={{
              flexDirection: isCollapsed ? "column" : "row",
              alignItems: "center",
              gap: "spacing2"
            }}
          >
            {tabs.map((tab) => (
              <TabItem
                key={tab.id}
                data-test-id={`tab-${tab.id}`}
                title={tab.title}
                icon={tab.icon}
                selected={currentTab.id === tab.id}
                sx={{
                  p: 0,
                  width: isCollapsed ? "25px" : "34px",
                  height: isCollapsed ? "25px" : "34px",
                  borderRadius: isCollapsed ? "5px" : "6px"
                }}
                onClick={() => {
                  if (isNavPaneCollapsed) setExpanded(true);
                  setNavigationTab(tab.id);
                }}
              />
            ))}
          </Flex>
          {!isCollapsed && currentTab.actions.length > 0 ? (
            <Flex sx={{ alignItems: "center", gap: "spacing4" }}>
              {currentTab.actions.map((action) => (
                <Button
                  key={action.id}
                  variant="tertiary"
                  sx={{ p: 0, bg: "transparent" }}
                  onClick={action.onClick}
                  title={action.title}
                  data-test-id={action.id}
                >
                  <action.icon size={15} color="icon-secondary" />
                </Button>
              ))}
            </Flex>
          ) : null}
        </Flex>
        <Box bg="separator" sx={{ width: "100%", height: "1px" }} />
        {isCollapsed || currentTab.id === "home" ? (
          <Button
            variant="new_accent"
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey) {
                return useEditorStore.getState().addTab();
              }

              CREATE_BUTTON_MAP.notes.onClick();
            }}
            onAuxClick={() => useEditorStore.getState().addTab()}
            data-test-id="create-note-button"
            sx={{
              alignItems: "center",
              justifyContent: "center",
              gap: "spacing4",
              display: "flex",
              my: "spacing4",
              px: "spacing4",
              py: isCollapsed ? "spacing4" : "spacing5",
              borderRadius: isCollapsed ? "radius1" : "radius2",
              fontSize: "sm",
              fontWeight: 600,
              width: isCollapsed ? "25px" : "100%",
              height: isCollapsed ? "25px" : undefined
            }}
          >
            <Plus size={15} color="accentForeground" />
            {isCollapsed ? null : (
              <Box
                as="span"
                sx={{ variant: "text.truncate", display: "block" }}
              >
                {strings.newNote()}
              </Box>
            )}
          </Button>
        ) : null}
      </Flex>

      <Flex
        id="navigation-menu"
        data-test-id="navigation-menu"
        sx={{
          flex: 1,
          overflow: "hidden",
          flexDirection: "column",
          justifyContent: "space-between"
        }}
        onContextMenu={async (e) => {
          e.preventDefault();
          Menu.openMenu(await getSidebarItemsAsMenuItems());
        }}
      >
        <Freeze freeze={isCollapsed || currentTab.id !== "notebooks"}>
          <Notebooks />
        </Freeze>
        <Freeze freeze={isCollapsed || currentTab.id !== "tags"}>
          <Tags />
        </Freeze>
        <Freeze freeze={currentTab.id !== "home" && !isCollapsed}>
          <FlexScrollContainer
            style={{
              flexDirection: "column",
              display: "flex"
            }}
            trackStyle={() => ({
              width: 3
            })}
            thumbStyle={() => ({ width: 3 })}
            suppressScrollX={true}
          >
            <Flex
              sx={{
                flexDirection: "column",
                gap: isCollapsed ? "spacing2" : "spacing1",
                px: "spacing4"
              }}
            >
              <Routes
                isCollapsed={isCollapsed}
                collapse={() => isNavPaneCollapsed && setExpanded(false)}
              />
              <Colors
                isCollapsed={isCollapsed}
                collapse={() => isNavPaneCollapsed && setExpanded(false)}
              />
              <Shortcuts
                isCollapsed={isCollapsed}
                collapse={() => isNavPaneCollapsed && setExpanded(false)}
              />
            </Flex>
          </FlexScrollContainer>
        </Freeze>
      </Flex>
      {currentTab.id === "home" && !isCollapsed && shouldShowWrapped() ? (
        <Button
          variant="accent"
          sx={{ m: 2 }}
          onClick={() => {
            hardNavigate("/wrapped");
          }}
        >
          {strings.wrappedTitle(new Date().getFullYear())}
        </Button>
      ) : null}
    </ScopedThemeProvider>
  );
}
export default React.memo(NavigationMenu);

function Routes({
  isCollapsed,
  collapse
}: {
  isCollapsed: boolean;
  collapse: () => void;
}) {
  const customizableSidebar = useIsFeatureAvailable("customizableSidebar");
  const hiddenRoutes = useAppStore((store) => store.hiddenRoutes);
  const isLoggedIn = useUserStore((store) => store.isLoggedIn);
  return (
    <ReorderableList
      items={routes
        .filter(
          customizableSidebar?.isAllowed
            ? (r) => !hiddenRoutes.includes(r.id)
            : () => true
        )
        .filter((r) => (r.loginRequired ? isLoggedIn : true))}
      orderKey={`sidebarOrder:routes`}
      order={() => db.settings.getSideBarOrder("routes")}
      onOrderChanged={(order) => db.settings.setSideBarOrder("routes", order)}
      context={{ isCollapsed, collapse }}
      renderItem={RouteItem}
    />
  );
}

function RouteItem({
  item,
  context
}: {
  item: Route;
  context?: { isCollapsed: boolean; collapse: () => void };
}) {
  const [location] = useLocation();
  const trash = useTrashStore((store) => store.trash);

  const selected =
    item.path === "/" ? location === item.path : location.startsWith(item.path);

  return (
    <SortableNavigationItem
      key={item.id}
      id={item.id}
      title={item.title}
      icon={item.icon}
      isCollapsed={context?.isCollapsed}
      onDrop={async (e) => {
        await handleDrop(e.dataTransfer, {
          type:
            item.path === "/trash"
              ? "trash"
              : item.path === "/favorites"
              ? "favorites"
              : item.path == "/archive"
              ? "archive"
              : undefined
        });
      }}
      selected={selected}
      onClick={() => {
        navigateToRoute(item.path);
        context?.collapse();
      }}
      menuItems={[
        ...(item.id === "trash"
          ? [
              {
                type: "button" as const,
                key: "clear-trash",
                title: strings.clearTrash(),
                isDisabled: !trash || trash.length === 0,
                iconComponent: Trash,
                onClick: async () => {
                  const ok = await ConfirmDialog.show({
                    title: strings.clearTrash(),
                    positiveButtonText: strings.clear(),
                    negativeButtonText: strings.cancel(),
                    subtitle: strings.clearTrashDesc(),
                    positiveButtonVariant: "new_error"
                  });
                  if (!ok) return;

                  try {
                    await useTrashStore.getState().clear();
                    showToast("success", strings.trashCleared());
                  } catch (e) {
                    if (e instanceof Error)
                      showToast(
                        "error",
                        `${strings.couldNotClearTrash()} ${strings.error()}: ${
                          e.message
                        }`
                      );
                  }
                }
              }
            ]
          : []),
        {
          type: "lazy-loader",
          key: "sidebar-items-loader",
          items: async () => [
            createSetDefaultHomepageMenuItem(
              item.id,
              "route",
              await isFeatureAvailable("customHomepage")
            )
          ]
        },
        {
          type: "separator",
          key: "sep32"
        },
        {
          type: "lazy-loader",
          key: "sidebar-items-loader",
          items: getSidebarItemsAsMenuItems
        }
      ]}
    >
      <ItemCount item={item} selected={selected} />
    </SortableNavigationItem>
  );
}

function Colors({
  isCollapsed,
  collapse
}: {
  isCollapsed: boolean;
  collapse: () => void;
}) {
  const customizableSidebar = useIsFeatureAvailable("customizableSidebar");
  const colors = useAppStore((store) => store.colors);
  const hiddenColors = useAppStore((store) => store.hiddenColors);
  const [showAllColors, setShowAllColors] = useState(
    isCollapsed ? true : false
  );
  const visibleColors = customizableSidebar?.isAllowed
    ? colors.filter((c) => !hiddenColors.includes(c.id))
    : colors;
  const hasMoreColors = visibleColors.length > 6;

  if (colors.length === 0) return null;
  return (
    <>
      <Box
        bg="separator"
        my={"spacing4"}
        sx={{ width: "100%", height: "1px" }}
      />
      <ReorderableList
        items={visibleColors}
        visibleItemLimit={showAllColors ? undefined : 6}
        orderKey={`sidebarOrder:colors`}
        order={() => db.settings.getSideBarOrder("colors")}
        onOrderChanged={(order) => db.settings.setSideBarOrder("colors", order)}
        renderItem={ColorItem}
        context={{ collapse, isCollapsed }}
      />
      {!isCollapsed && hasMoreColors ? (
        <Flex
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            px: "spacing2",
            minHeight: "spacing5",
            mt: "spacing3"
          }}
        >
          <Text variant="body" sx={{ fontSize: "xs" }}>
            {showAllColors ? "" : `+${visibleColors.length - 6} more`}
          </Text>
          <Button
            onClick={() => setShowAllColors((expanded) => !expanded)}
            sx={{
              color: "accent",
              fontSize: "xs",
              fontWeight: "medium",
              lineHeight: 1,
              p: 0
            }}
          >
            {showAllColors ? strings.viewLess() : strings.viewAll()}
          </Button>
        </Flex>
      ) : null}
    </>
  );
}

function ColorItem({
  item: color,
  context
}: {
  item: Color;
  context?: { isCollapsed: boolean; collapse: () => void };
}) {
  const currentContext = useNoteStore((store) =>
    store.context?.type === "color" ? store.context : null
  );
  return (
    <SortableNavigationItem
      id={color.id}
      key={color.id}
      title={color.title}
      isCollapsed={context?.isCollapsed}
      icon={Ellipse}
      iconSize={10}
      collapsedIconSize={10}
      selected={currentContext?.id === color.id}
      color={color.colorCode}
      onClick={() => {
        navigateToRoute(`/colors/${color.id}`);
        context?.collapse();
      }}
      onDrop={(e) => handleDrop(e.dataTransfer, color)}
      menuItems={[
        {
          type: "button",
          key: "rename-color",
          title: strings.renameColor(),
          onClick: () => RenameColorDialog.show(color),
          iconComponent: PencilSimple
        },
        {
          type: "button",
          key: "remove-color",
          title: strings.removeColor(),
          onClick: async () => {
            await db.colors.remove(color.id);
            await useAppStore.getState().refreshNavItems();
          },
          iconComponent: Backspace
        },
        {
          type: "button",
          key: "copy-link",
          title: strings.copyLink(),
          icon: InternalLink.path,
          onClick: () => {
            const link = createInternalLink("color", color.id);
            writeToClipboard({
              "text/plain": link,
              "text/html": `<a href="${link}">${color.title}</a>`,
              "text/markdown": `[${color.title}](${link})`
            });
          },
          iconComponent: LinkHorizontal
        },
        {
          type: "lazy-loader",
          key: "sidebar-items-loader2",
          items: async () => [
            createSetDefaultHomepageMenuItem(
              color.id,
              color.type,
              await isFeatureAvailable("customHomepage")
            )
          ]
        },
        {
          type: "separator",
          key: "sep32"
        },
        {
          type: "lazy-loader",
          key: "sidebar-items-loader",
          items: getSidebarItemsAsMenuItems
        }
      ]}
    >
      <ItemCount item={color} />
    </SortableNavigationItem>
  );
}

function Shortcuts({
  isCollapsed,
  collapse
}: {
  isCollapsed: boolean;
  collapse: () => void;
}) {
  const shortcuts = useAppStore((store) => store.shortcuts);
  if (shortcuts.length === 0) return null;
  return (
    <>
      <Box
        bg="separator"
        my={"spacing4"}
        sx={{ width: "100%", height: "1px" }}
      />
      <ReorderableList
        items={shortcuts}
        orderKey={`sidebarOrder:shortcuts`}
        order={() => db.settings.getSideBarOrder("shortcuts")}
        onOrderChanged={(order) =>
          db.settings.setSideBarOrder("shortcuts", order)
        }
        context={{ isCollapsed, collapse }}
        renderItem={ShortcutItem}
      />
    </>
  );
}

function ShortcutItem({
  item,
  context
}: {
  item: Notebook | Tag;
  context?: { isCollapsed: boolean; collapse: () => void };
}) {
  const currentContext = useNoteStore((store) =>
    store.context?.type === "tag" || store.context?.type === "notebook"
      ? store.context
      : null
  );

  return (
    <SortableNavigationItem
      id={item.id}
      key={item.id}
      title={item.title}
      isCollapsed={context?.isCollapsed}
      menuItems={[
        {
          type: "lazy-loader",
          key: "sidebar-items-loader",
          items: async () => [
            createSetDefaultHomepageMenuItem(
              item.id,
              item.type,
              await isFeatureAvailable("customHomepage")
            )
          ]
        },
        {
          type: "button",
          key: "removeshortcut",
          title: strings.doActions.remove.shortcut(1),
          iconComponent: LinkBreak,
          onClick: async () => {
            await db.shortcuts.remove(item.id);
            useAppStore.getState().refreshNavItems();
          }
        }
      ]}
      icon={
        item.type === "notebook"
          ? NotebookIcon
          : item.type === "tag"
          ? TagIcon
          : Topic
      }
      iconSize={14}
      selected={currentContext?.id === item.id}
      onDrop={(e) => handleDrop(e.dataTransfer, item)}
      onClick={async () => {
        navigateToRoute(
          item.type === "notebook"
            ? `/notebooks/${item.id}`
            : `/tags/${item.id}`
        );
        context?.collapse();
      }}
    >
      <ItemCount item={item} />
    </SortableNavigationItem>
  );
}

function ItemCount({
  item,
  selected = false
}: {
  item: Route | Color | Notebook | Tag;
  selected?: boolean;
}) {
  const notes = useNoteStore((store) => store.notes);
  const reminders = useReminderStore((store) => store.reminders);
  const trash = useTrashStore((store) => store.trash);
  const monographs = useMonographStore((store) => store.monographs);
  const [count, setCount] = useState(0);

  useEffect(() => {
    (async function () {
      if ("type" in item) {
        if (item.type === "color") return db.colors.count(item.id);
        else if (item.type === "notebook" || item.type === "tag")
          return db.relations.from(item, "note").count();
      } else {
        switch (item.id) {
          case "notes":
            return notes?.length || 0;
          case "favorites":
            return db.notes.favorites.count();
          case "reminders":
            return reminders?.length || 0;
          case "trash":
            return trash?.length || 0;
          case "monographs":
            return monographs?.length || 0;
          case "archive":
            return db.notes.archived.count();
          default:
            return 0;
        }
      }
    })().then((c) => setCount(c || 0));
  }, [item, notes, trash, monographs, reminders]);
  return (
    <Text
      variant="subBody"
      sx={{
        fontSize: "3xs",
        color: selected ? "paragraph" : "paragraph-secondary"
      }}
    >
      {count}
    </Text>
  );
}

function NavigationDropdown() {
  const user = useUserStore((store) => store.user);
  const profile = useSettingStore((store) => store.profile);
  const theme = useThemeStore((store) => store.colorScheme);
  const toggleNightMode = useThemeStore((store) => store.toggleColorScheme);
  const setFollowSystemTheme = useThemeStore(
    (store) => store.setFollowSystemTheme
  );

  const isSubscribed = useMemo(() => isUserSubscribed(user), [user]);

  const notLoggedIn = Boolean(!user || !user.id);

  return (
    <Button
      variant="secondary"
      onClick={(e) => {
        e.preventDefault();
        Menu.openMenu(
          [
            {
              type: "popup",
              component: () => <UserProfile minimal />,
              key: "profile"
            },
            {
              type: "separator",
              key: "sep"
            },
            {
              type: "button",
              title: strings.darkMode(),
              key: "toggle-theme-mode",
              iconComponent: MoonStars,
              isChecked: theme === "dark",
              onClick: () => {
                setFollowSystemTheme(false);
                toggleNightMode();
              }
            },
            {
              type: "button",
              title: strings.upgradeToPro(),
              icon: Pro.path,
              key: "upgrade",
              onClick: () => BuyDialog.show({}),
              isHidden: notLoggedIn || !isSubscribed
            },
            {
              type: "button",
              title: settings.title,
              key: settings.id,
              iconComponent: GearSix,
              onClick: () => {
                hashNavigate(settings.path);
              }
            },
            {
              type: "button",
              title: strings.helpAndSupport(),
              iconComponent: Question,
              key: "help-and-support",
              onClick: () => {
                window.open("https://notesnook.com/help/", "_blank");
              }
            },
            {
              type: "button",
              title: strings.login(),
              iconComponent: SignIn,
              key: "login",
              isHidden: !notLoggedIn,
              onClick: () => hardNavigate("/login")
            },
            {
              type: "button",
              title: strings.logout(),
              iconComponent: SignOut,
              key: "logout",
              isHidden: notLoggedIn,
              onClick: () => logout()
            }
          ],
          {
            position: {
              target: e.currentTarget,
              isTargetAbsolute: true,
              location: "below",
              yOffset: 5
            }
          }
        );
      }}
      data-test-id="profile-dropdown"
      sx={{
        size: 32,
        borderRadius: "radius5",
        cursor: "pointer",
        position: "relative",
        border: "1px solid var(--border)",
        alignItems: "center",
        p: 0
      }}
    >
      {!user || !user.id || !profile?.profilePicture ? (
        <Flex
          sx={{
            bg: "background-tertiary",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "radius5"
          }}
        >
          <UserProfileIcon size={17} color="icon-secondary" />
        </Flex>
      ) : (
        <Image
          sx={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            borderRadius: "radius5"
          }}
          src={profile.profilePicture}
        />
      )}
    </Button>
  );
}

type ReorderableListProps<T> = {
  orderKey: string;
  items: T[];
  visibleItemLimit?: number;
  context?: any;
  renderItem: (props: { item: T; context?: any }) => JSX.Element;
  onOrderChanged: (newOrder: string[]) => void;
  order: () => string[];
};

function ReorderableList<T extends { id: string }>(
  props: ReorderableListProps<T>
) {
  const {
    orderKey,
    items,
    visibleItemLimit,
    renderItem: Item,
    onOrderChanged,
    context,
    order: _order
  } = props;
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 10
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );
  const [activeItem, setActiveItem] = useState<T>();
  const [order, setOrder] = usePersistentState<string[]>(orderKey, _order());
  const customizableSidebar = useIsFeatureAvailable("customizableSidebar");
  const orderedItems = customizableSidebar?.isAllowed
    ? orderItems(items, order)
    : items;
  const renderedItems = visibleItemLimit
    ? orderedItems.slice(0, visibleItemLimit)
    : orderedItems;

  useEffect(() => {
    setOrder(_order());
  }, [_order]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      cancelDrop={async () => {
        return (
          !customizableSidebar || !(await checkFeature(customizableSidebar))
        );
      }}
      onDragStart={(event) => {
        setActiveItem(orderedItems.find((i) => i.id === event.active.id));
      }}
      onDragEnd={(event) => {
        const { active, over } = event;

        const overId = over?.id as string;
        if (overId && active.id !== overId) {
          const transitionOrder =
            order.length === 0 || order.length !== orderedItems.length
              ? orderedItems.map((i) => i.id)
              : order;
          const newIndex = transitionOrder.indexOf(overId);
          const oldIndex = transitionOrder.indexOf(active.id as string);
          const newOrder = arrayMove(transitionOrder, oldIndex, newIndex);
          setOrder(newOrder);
          onOrderChanged(newOrder);
        }
        setActiveItem(undefined);
      }}
      measuring={{
        droppable: { strategy: MeasuringStrategy.Always }
      }}
    >
      <SortableContext
        items={renderedItems}
        strategy={verticalListSortingStrategy}
      >
        {renderedItems.map((item) => (
          <Item key={item.id} item={item} context={context} />
        ))}

        <DragOverlay
          dropAnimation={{
            duration: 500,
            easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)"
          }}
        >
          {activeItem && <Item item={activeItem} context={context} />}
        </DragOverlay>
      </SortableContext>
    </DndContext>
  );
}

function orderItems<T extends { id: string }>(items: T[], order: string[]) {
  const sorted: T[] = [];
  order.forEach((id) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    sorted.push(item);
  });
  sorted.push(...items.filter((i) => !order.includes(i.id)));
  return sorted;
}

function toMenuItems<T extends { id: string; title: string }>(
  items: T[],
  hiddenIds: string[],
  onHiddenIdsUpdated: (ids: string[]) => void,
  customizableSidebar: FeatureResult<"customizableSidebar">,
  extraProps?: (item: T) => Partial<MenuItem>
): MenuItem[] {
  return items.map((item) => ({
    ...extraProps?.(item),
    type: "button",
    key: item.id,
    title: item.title,
    isChecked: !hiddenIds.includes(item.id),
    premium: !customizableSidebar.isAllowed,
    onClick: withFeatureCheck(customizableSidebar, async () => {
      const copy = hiddenIds.slice();
      const index = copy.indexOf(item.id);
      if (index > -1) copy.splice(index, 1);
      else copy.push(item.id);
      onHiddenIdsUpdated(copy);
    })
  }));
}

async function getSidebarItemsAsMenuItems(): Promise<MenuItem[]> {
  const customizableSidebar = await isFeatureAvailable("customizableSidebar");
  const colors = useAppStore.getState().colors;
  const hiddenColors = customizableSidebar.isAllowed
    ? useAppStore.getState().hiddenColors
    : [];
  const hiddenRoutes = customizableSidebar.isAllowed
    ? useAppStore.getState().hiddenRoutes
    : [];
  return [
    {
      key: "reset-sidebar",
      type: "button",
      title: strings.resetSidebar(),
      onClick: () => {
        db.settings
          .setSideBarHiddenItems("routes", [])
          .then(() => db.settings.setSideBarHiddenItems("colors", []))
          .then(() => db.settings.setSideBarOrder("colors", []))
          .then(() => db.settings.setSideBarOrder("routes", []))
          .then(() => db.settings.setSideBarOrder("shortcuts", []))
          .then(() => {
            useAppStore.getState().setHiddenRoutes([]);
            useAppStore.getState().setHiddenColors([]);
          });
      },
      iconComponent: ArrowCounterClockwise
    },
    { type: "separator", key: "sep" },
    ...toMenuItems(
      orderItems(routes, db.settings.getSideBarOrder("routes")),
      hiddenRoutes,
      (ids) =>
        db.settings
          .setSideBarHiddenItems("routes", ids)
          .then(() => useAppStore.getState().setHiddenRoutes(ids)),
      customizableSidebar,
      (item) => ({ iconComponent: item.icon })
    ),
    { type: "separator", key: "sep", isHidden: colors.length <= 0 },
    ...toMenuItems(
      orderItems(colors, db.settings.getSideBarOrder("colors")),
      hiddenColors,
      (ids) =>
        db.settings
          .setSideBarHiddenItems("colors", ids)
          .then(() => useAppStore.getState().setHiddenColors(ids)),
      customizableSidebar,
      (item) => ({
        iconComponent: Ellipse,
        styles: { icon: { color: item.colorCode } }
      })
    )
  ] as MenuItem[];
}

function navigateToRoute(path: string) {
  if (!isMobile() && getCurrentPath() === path) {
    if (useSearchStore.getState().isSearching)
      return useSearchStore.getState().resetSearch();
    return useAppStore.getState().toggleListPane();
  }
  useAppStore.getState().toggleListPane(true);
  navigate(path);
}
