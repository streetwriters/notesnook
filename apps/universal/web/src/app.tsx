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

import { Suspense, useEffect, useRef, useState } from "react";
import { Box, Flex, TITLE_BAR_HEIGHT, ToastHost } from "@notesnook/ui-kit";
import { ScopedThemeProvider } from "./components/theme-provider";
import useMobile from "./hooks/use-mobile";
import useTablet from "./hooks/use-tablet";
import { useStore } from "./stores/app-store";
import NavigationMenu from "./components/navigation-menu";
import StatusBar from "./components/status-bar";
import { FlexScrollContainer } from "./components/scroll-container";
import CachedRouter from "./components/cached-router";
import { WebExtensionRelay } from "./utils/web-extension-relay";
import {
  Pane,
  SplitPane
} from "./components/split-pane";
import type { SplitPaneHandle as SplitPaneImperativeHandle } from "./components/split-pane";
import GlobalMenuWrapper from "./components/global-menu-wrapper";
import AppEffects from "./app-effects";
import HashRouter from "./components/hash-router";
import { useWindowFocus } from "./hooks/use-window-focus";
import { Global } from "@emotion/react";
import useSlider from "./hooks/use-slider";
import { AppEventManager, AppEvents } from "./common/app-events";
import { STATUS_BAR_HEIGHT } from "./common/constants";
import { NavigationEvents } from "./navigation";
import { EditorActionBar } from "./components/editor/action-bar";

new WebExtensionRelay();

function App() {
  const isMobile = useMobile();
  const isFocusMode = useStore((store) => store.isFocusMode);
  const isNavPaneCollapsed = useStore((store) => store.isNavPaneCollapsed);
  const [isMobileSideMenuOpen, setIsMobileSideMenuOpen] = useState(false);
  const [isMobileEditorActive, setIsMobileEditorActive] = useState(false);
  const { isFocused } = useWindowFocus();
  const navPane = useRef<SplitPaneImperativeHandle>(null);
  console.timeEnd("loading app");

  useEffect(() => {
    if (isMobile) {
      useStore.setState({
        isNavPaneCollapsed: false
      });
    }
  }, [isMobile]);

  return (
    <>
      {isFocused ? null : (
        <Global
          styles={`
          .pane-nav-pane {
            opacity: 0.7;
          }
        `}
        />
      )}
      <Suspense fallback={<div style={{ display: "none" }} />}>
        <div id="menu-wrapper">
          <GlobalMenuWrapper />
        </div>
      </Suspense>
      <AppEffects />

      <Flex
        id="app"
        bg="background"
        className={isFocusMode ? "app-focus-mode" : ""}
        sx={{
          overflow: "hidden",
          flexDirection: "column",
          height: "100%"
        }}
      >
        <ScopedThemeProvider scope="titleBar">
          <Flex
            className="editor-action-bar"
            sx={{
              position: "relative",
              zIndex: 2,
              height: TITLE_BAR_HEIGHT,
              bg: "background",
              px: "spacing4",
              borderBottom: "1px solid",
              borderColor: "border"
            }}
          >
            <EditorActionBar
              isMobileEditorActive={isMobileEditorActive}
              isSidebarCollapsed={
                isMobile ? !isMobileSideMenuOpen : isNavPaneCollapsed
              }
              onSidebarToggle={() => {
                if (isMobile) {
                  const nextOpenState = !isMobileSideMenuOpen;
                  setIsMobileSideMenuOpen(nextOpenState);
                  AppEventManager.publish(
                    AppEvents.toggleSideMenu,
                    nextOpenState
                  );
                } else if (isNavPaneCollapsed) {
                  navPane.current?.reset(0);
                } else {
                  navPane.current?.collapse(0);
                }
              }}
            />
          </Flex>
        </ScopedThemeProvider>
        {isMobile ? (
          <MobileAppContents
            onSideMenuVisibilityChange={setIsMobileSideMenuOpen}
            onEditorPaneVisibilityChange={setIsMobileEditorActive}
          />
        ) : (
          <DesktopAppContents navPane={navPane} />
        )}
        <ToastHost bottom={STATUS_BAR_HEIGHT + 10} />
      </Flex>
    </>
  );
}

export default App;

function DesktopAppContents({
  navPane
}: {
  navPane: { current: SplitPaneImperativeHandle | null };
}) {
  const isFocusMode = useStore((store) => store.isFocusMode);
  const isListPaneVisible = useStore((store) => store.isListPaneVisible);
  const isTablet = useTablet();

  useEffect(() => {
    if (isTablet) navPane.current?.collapse(0);
    else if (navPane.current?.isCollapsed(0)) navPane.current?.expand(0);
  }, [isTablet]);

  useEffect(() => {
    const event = AppEventManager.subscribe(
      AppEvents.revealItemInList,
      async (id?: string) => {
        if (!useStore.getState().isListPaneVisible) {
          useStore.getState().toggleListPane(true);
          setTimeout(() => {
            AppEventManager.publish(AppEvents.revealItemInList, id);
          }, 500);
        }
      }
    );

    const navEvent = NavigationEvents.subscribe("onNavigate", () => {
      useStore.getState().toggleListPane(true);
    });
    return () => {
      navEvent.unsubscribe();
      event.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isListPaneVisible) {
      if (navPane.current?.hasExpandedSize(1)) {
        navPane.current?.expand(1);
      } else {
        navPane.current?.reset(1);
      }
    } else {
      navPane.current?.collapse(1);
    }
  }, [isListPaneVisible]);

  return (
    <>
      <Flex
        variant="rowFill"
        sx={{
          overflow: "hidden"
        }}
      >
        <SplitPane
          ref={navPane}
          autoSaveId="global-panel-group"
          direction="vertical"
          onChange={(sizes) => {
            useStore.setState({
              isNavPaneCollapsed: sizes[0] <= 70,
              isListPaneVisible: sizes[1] > 5 // we keep a 5px margin just to be safe
            });
          }}
        >
          {isFocusMode ? null : (
            <Pane
              id="nav-pane"
              initialSize={isTablet ? 0 : 250}
              snapSize={150}
              minSize={50}
              maxSize={isTablet ? 0 : 500}
              sx={{
                overflow: "initial",
                zIndex: 3
              }}
            >
              <NavigationMenu
                onExpand={() => navPane.current?.reset(0)}
                canExpand={!isTablet}
              />
            </Pane>
          )}
          {isFocusMode ? null : (
            <Pane
              id="list-pane"
              initialSize={380}
              sx={{ flex: 1, display: "flex" }}
              snapSize={120}
              maxSize={1000}
            >
              <ScopedThemeProvider
                className="listMenu"
                scope="list"
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  bg: "background",
                  borderRight: "1px solid var(--separator)"
                }}
              >
                <CachedRouter />
              </ScopedThemeProvider>
            </Pane>
          )}
          <Pane
            id="editor-pane"
            sx={{
              flex: 1,
              display: "flex",
              backgroundColor: "var(--background)",
              overflow: "hidden",
              flexDirection: "column"
            }}
          >
            {<HashRouter />}
          </Pane>
        </SplitPane>
      </Flex>
      <StatusBar />
    </>
  );
}

function getSlides(slider: HTMLElement) {
  return Array.from(slider.children).filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && !node.classList.contains("ms-track-box")
  );
}

function MobileAppContents({
  onSideMenuVisibilityChange,
  onEditorPaneVisibilityChange
}: {
  onSideMenuVisibilityChange: (isOpen: boolean) => void;
  onEditorPaneVisibilityChange: (isActive: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const programmaticScroll = useRef<number | null>(null);
  const { index, slideToIndex } = useSlider({
    initialIndex: 0,
    onChange: (current) => {
      onSideMenuVisibilityChange(current === 0);
      onEditorPaneVisibilityChange(current === 2);
    }
  });

  // The panes are laid out in a scroll-snap container: the index scrolls it...
  useEffect(() => {
    const slider = ref.current;
    if (!slider) return;
    const slide = getSlides(slider)[index];
    if (!slide || Math.round(slider.scrollLeft) === slide.offsetLeft) return;
    programmaticScroll.current = slide.offsetLeft;
    const timeout = setTimeout(() => {
      slider.scrollTo({ left: slide.offsetLeft, behavior: "smooth" });
    }, 100);
    // Do not trust a scroll that never arrives (a swipe can interrupt it).
    const release = setTimeout(() => (programmaticScroll.current = null), 800);
    return () => {
      clearTimeout(timeout);
      clearTimeout(release);
    };
  }, [index]);

  // ...and a swipe to a pane sets the index, while dimming the list on the way.
  useEffect(() => {
    const slider = ref.current;
    if (!slider) return;
    function onScroll() {
      if (!slider) return;
      const position = slider.scrollLeft;
      const offset = 70;
      const width = 300;
      const percent = offset - (position / width) * offset;
      const overlay = document.getElementById("overlay");
      if (overlay) {
        if (percent > 0) {
          overlay.style.opacity = `${percent}%`;
          overlay.style.pointerEvents = "all";
        } else {
          overlay.style.opacity = "0%";
          overlay.style.pointerEvents = "none";
        }
      }

      const target = programmaticScroll.current;
      if (target !== null) {
        if (Math.round(position) === target) programmaticScroll.current = null;
        return;
      }
      const reached = getSlides(slider).findIndex(
        (slide) => slide.offsetLeft === Math.round(position)
      );
      if (reached > -1) slideToIndex(reached);
    }
    slider.addEventListener("scroll", onScroll);
    return () => slider.removeEventListener("scroll", onScroll);
  }, [slideToIndex]);

  useEffect(() => {
    const toggleSideMenuEvent = AppEventManager.subscribe(
      AppEvents.toggleSideMenu,
      (state) => slideToIndex(state ? 0 : 1)
    );
    const toggleEditorEvent = AppEventManager.subscribe(
      AppEvents.toggleEditor,
      (state) => slideToIndex(state ? 2 : 1)
    );
    return () => {
      toggleSideMenuEvent.unsubscribe();
      toggleEditorEvent.unsubscribe();
    };
  }, [slideToIndex]);

  return (
    <FlexScrollContainer
      scrollRef={ref}
      id="slider"
      suppressScrollX
      style={{
        display: "flex",
        flexDirection: "row",
        overflowY: "hidden",
        scrollSnapType: "x mandatory",
        scrollBehavior: "smooth",
        WebkitOverflowScrolling: "touch",
        scrollSnapStop: "always",
        overscrollBehavior: "contain",
        overflowX: "auto",
        flex: 1
      }}
    >
      <Flex
        className="mobile-nav-pane"
        sx={{
          scrollSnapAlign: "start",
          scrollSnapStop: "always",
          width: 300,
          flexShrink: 0
        }}
      >
        <NavigationMenu canExpand={false} />
      </Flex>
      <Flex
        className="mobile-list-pane"
        variant="columnFill"
        sx={{
          position: "relative",
          scrollSnapAlign: "start",
          scrollSnapStop: "always",
          flexShrink: 0,
          width: "100vw"
        }}
      >
        <CachedRouter />
        <Box
          id="overlay"
          onClick={() => slideToIndex(1)}
          sx={{
            position: "absolute",
            width: "100%",
            height: "100%",
            top: 0,
            left: 0,
            zIndex: 999,
            opacity: 0,
            visibility: "visible",
            pointerEvents: "none"
          }}
          bg="black"
        />
      </Flex>
      <Flex
        className="mobile-editor-pane"
        sx={{
          scrollSnapAlign: "start",
          scrollSnapStop: "always",
          flexDirection: "column",
          flexShrink: 0,
          width: "100vw"
        }}
      >
        <HashRouter />
      </Flex>
    </FlexScrollContainer>
  );
}
