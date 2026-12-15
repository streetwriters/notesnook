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

import {
  Component,
  FunctionComponent,
  memo,
  PropsWithChildren,
  useSyncExternalStore
} from "react";
import { createPortal } from "react-dom";
import { EmotionThemeProvider } from "@notesnook/theme";
import { Text } from "@theme-ui/components";
import { Editor } from "@tiptap/core";
import { useToolbarStore } from "../../toolbar/stores/toolbar-store.js";

type MountedPortal = {
  key: number;
  container: HTMLElement;
  Component: FunctionComponent;
};

const providers = new WeakMap<Editor, PortalProviderAPI>();

export function getPortalProvider(editor: Editor) {
  let provider = providers.get(editor);
  if (!provider) {
    provider = new PortalProviderAPI();
    providers.set(editor, provider);
  }
  return provider;
}

let nextKey = 0;

export class PortalProviderAPI {
  private portals = new Map<HTMLElement, MountedPortal>();
  private snapshot: MountedPortal[] = [];
  private listeners = new Set<() => void>();
  private isNotifyQueued = false;

  render(Component: FunctionComponent, container: HTMLElement) {
    const key = this.portals.get(container)?.key ?? nextKey++;
    this.portals.set(container, { key, container, Component });
    this.notify();
  }

  remove(container: HTMLElement) {
    if (this.portals.delete(container)) this.notify();
  }

  private notify() {
    if (this.isNotifyQueued) return;
    this.isNotifyQueued = true;
    queueMicrotask(() => {
      this.isNotifyQueued = false;
      this.snapshot = Array.from(this.portals.values());
      this.listeners.forEach((listener) => listener());
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;
}

export function EditorPortals(props: { editor: Editor }) {
  const provider = getPortalProvider(props.editor);
  const portals = useSyncExternalStore(
    provider.subscribe,
    provider.getSnapshot,
    provider.getSnapshot
  );
  const isMobile = useToolbarStore((store) => store.isMobile);

  return (
    <EmotionThemeProvider
      scope="editor"
      injectCssVars={false}
      theme={isMobile ? { space: [0, 10, 12, 20] } : undefined}
    >
      {portals.map((portal) => (
        <Portal key={portal.key} portal={portal} />
      ))}
    </EmotionThemeProvider>
  );
}

const Portal = memo(function Portal(props: { portal: MountedPortal }) {
  const { container, Component } = props.portal;
  return createPortal(
    <PortalErrorBoundary>
      <Component />
    </PortalErrorBoundary>,
    container
  );
});

class PortalErrorBoundary extends Component<
  PropsWithChildren,
  { error?: unknown }
> {
  state: { error?: unknown } = {};

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    queueMicrotask(() => {
      throw error;
    });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Text
        as="span"
        variant="subBody"
        sx={{
          display: "inline-block",
          color: "paragraph-error",
          bg: "background-error",
          borderRadius: "default",
          px: 1,
          userSelect: "none"
        }}
      >
        {`Failed to render: ${
          error instanceof Error ? error.message : String(error)
        }`}
      </Text>
    );
  }
}
