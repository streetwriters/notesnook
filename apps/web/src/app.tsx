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

import { Suspense, useEffect, useRef } from "react";
import { Box, Flex } from "@theme-ui/components";
import { ScopedThemeProvider } from "./components/theme-provider";
import useMobile from "./hooks/use-mobile";
import useTablet from "./hooks/use-tablet";
import { useStore } from "./stores/app-store";
import { useStore as useSettingStore } from "./stores/setting-store";
import { Toaster } from "react-hot-toast";
import NavigationMenu from "./components/navigation-menu";
import StatusBar from "./components/status-bar";
import { JournalBar } from "./components/journal-bar";
import { FocusModeControls } from "./components/focus-mode-controls";
import { FlexScrollContainer } from "./components/scroll-container";
import CachedRouter from "./components/cached-router";
import { WebExtensionRelay } from "./utils/web-extension-relay";
import {
  Pane,
  SplitPane,
  SplitPaneImperativeHandle
} from "./components/split-pane";
import GlobalMenuWrapper from "./components/global-menu-wrapper";
import AppEffects from "./app-effects";
import HashRouter from "./components/hash-router";
import { useWindowFocus } from "./hooks/use-window-focus";
import { Global } from "@emotion/react";
import { isMac } from "./utils/platform";
import useSlider from "./hooks/use-slider";
import { AppEventManager, AppEvents } from "./common/app-events";
import { TITLE_BAR_HEIGHT } from "./components/title-bar";
import { getFontSizes } from "@notesnook/theme/theme/font/fontsize.js";
import { useWindowControls } from "./hooks/use-window-controls";
import { STATUS_BAR_HEIGHT } from "./common/constants";
import { NavigationEvents } from "./navigation";

new WebExtensionRelay();

function App() {
  const isMobile = useMobile();
  const isFocusMode = useStore((store) => store.isFocusMode);
  const { isFocused } = useWindowFocus();
  const { isFullscreen } = useWindowControls();
  const hasNativeTitlebar =
    useSettingStore.getState().desktopIntegrationSettings?.nativeTitlebar;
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
          .nav-pane {
            opacity: 0.7;
          }
        `}
        />
      )}
      {IS_DESKTOP_APP && isMac() && !isFullscreen && !hasNativeTitlebar ? (
        <Global
          // These styles to make sure the app content doesn't overlap with the traffic lights.
          styles={`
            .nav-pane .theme-scope-navigationMenu,
            .mobile-nav-pane .theme-scope-navigationMenu {
              padding-top: env(titlebar-area-height) !important;
            }
            .editor-pane:first-of-type .editor-action-bar,
            .mobile-editor-pane.pane-active .editor-action-bar,
            .mobile-list-pane.pane-active .route-container-header {
                padding-left: 80px;
            }
            .route-container-header, .editor-action-bar {
                transition: padding-left 0.4s ease-out;
            }
            .editor-action-bar {
              border-bottom: none;
            }
            .route-container-header .routeHeader {
              font-size: ${getFontSizes().title};
            }
            // .global-split-pane .react-split__sash {
            //   height: calc(100% - ${TITLE_BAR_HEIGHT}px);
            // }
          `}
        />
      ) : null}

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
          flex: "1 1 0%",
          minHeight: 0,
          minWidth: 0
        }}
      >
        {!isFocusMode && <JournalBar />}
        {isMobile ? <MobileAppContents /> : <DesktopAppContents />}
        {isFocusMode && <FocusModeControls />}
        <Toaster
          containerClassName="toasts-container"
          containerStyle={{ bottom: STATUS_BAR_HEIGHT + 10 }}
        />
      </Flex>
    </>
  );
}

export default App;

function DesktopAppContents() {
  const isFocusMode = useStore((store) => store.isFocusMode);
  const isListPaneVisible = useStore((store) => store.isListPaneVisible);
  const isTablet = useTablet();
  const navPane = useRef<SplitPaneImperativeHandle>(null);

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
      // The tree tab keeps the notes list hidden.
      if (useStore.getState().navigationTab === "notebooks") return;
      useStore.getState().toggleListPane(true);
    });
    return () => {
      navEvent.unsubscribe();
      event.unsubscribe();
    };
  }, []);

  // The tree tab shows notes itself, so it hides the notes list to leave
  // two panes: tree and editor, as in Appotree.
  const navigationTab = useStore((store) => store.navigationTab);
  useEffect(() => {
    const show = navigationTab !== "notebooks";
    useStore.getState().toggleListPane(show);
    // The split pane reports its saved sizes once it has laid out; apply the
    // choice again after that.
    const timeout = setTimeout(
      () => useStore.getState().toggleListPane(show),
      300
    );
    return () => clearTimeout(timeout);
  }, [navigationTab]);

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
          className="global-split-pane"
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
            <Pane
              id="nav-pane"
              initialSize={isTablet ? 0 : 300}
              className={`nav-pane`}
              snapSize={150}
              minSize={50}
              maxSize={isTablet ? 0 : 500}
              style={{
                overflow: "initial",
                zIndex: 3
              }}
            >
              <NavigationMenu
                onExpand={() => navPane.current?.reset(0)}
                canExpand={!isTablet}
              />
            </Pane>
            <Pane
              id="list-pane"
              initialSize={380}
              style={{ flex: 1, display: "flex" }}
              snapSize={120}
              maxSize={1000}
              className="list-pane"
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
          <Pane
            id="editor-pane"
            className="editor-pane"
            style={{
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
      {!isFocusMode && <StatusBar />}
    </>
  );
}

function MobileAppContents() {
  const isFocusMode = useStore((store) => store.isFocusMode);
  const wasFocused = useRef(false);
  const { ref, slideToIndex } = useSlider({
    onSliding: (_e, { position, firstSlideWidth }) => {
      const percent = Math.max(0, Math.min(70, 70 * (1 - position / firstSlideWidth)));
      const overlay = document.getElementById("overlay");
      if (!overlay) return;
      if (percent > 0) {
        overlay.style.opacity = String(percent / 100);
        overlay.style.pointerEvents = "all";
      } else {
        overlay.style.opacity = "0";
        overlay.style.pointerEvents = "none";
      }
    },
    onChange: (e, { slide, lastSlide }) => {
      if (useStore.getState().isFocusMode) return;
      slide.node.classList.add("pane-active");
      lastSlide?.node.classList.remove("pane-active");
    }
  });

  useEffect(() => {
    if (isFocusMode) {
      wasFocused.current = true;
      if (ref.current) ref.current.scrollLeft = 0;
      return;
    }
    if (!wasFocused.current) return;
    wasFocused.current = false;
    // Restore the editor slide after the hidden panes have been laid out.
    const timer = setTimeout(() => slideToIndex(2), 100);
    return () => clearTimeout(timer);
  }, [isFocusMode, slideToIndex]);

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
        WebkitOverflowScrolling: "touch",
        scrollSnapStop: "always",
        overscrollBehavior: "contain",
        overflowX: "auto",
        position: "relative",
        minHeight: 0,
        minWidth: 0,
        flex: "1 1 0%"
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
          width: "100%",
          minHeight: 0,
          minWidth: 0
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
          width: "100%",
          minHeight: 0,
          minWidth: 0
        }}
      >
        <HashRouter />
      </Flex>
    </FlexScrollContainer>
  );
}
