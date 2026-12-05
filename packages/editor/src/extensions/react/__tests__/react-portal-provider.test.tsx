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

import { act, PropsWithChildren, useEffect } from "react";
import { test, expect, vi, beforeAll } from "vitest";
import { createRoot } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { EditorPortals, getPortalProvider } from "../react-portal-provider.js";

vi.mock("@notesnook/theme", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  EmotionThemeProvider: (props: PropsWithChildren) => props.children
}));

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

async function mountPortals() {
  const editor = {} as Editor;
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<EditorPortals editor={editor} />));
  return {
    provider: getPortalProvider(editor),
    unmount: () => act(async () => root.unmount())
  };
}

function createView(name: string) {
  const container = document.createElement("div");
  const onRender = vi.fn();
  const onUnmount = vi.fn();
  const view = { name, throws: false };
  const Component = () => {
    onRender();
    useEffect(() => onUnmount, []);
    if (view.throws) throw new Error("failed");
    return <span>{view.name}</span>;
  };
  return { view, container, Component, onRender, onUnmount };
}

test("all node views render into one root and update independently", async () => {
  const { provider, unmount } = await mountPortals();
  const a = createView("a");
  const b = createView("b");

  await act(async () => {
    provider.render(a.Component, a.container);
    provider.render(b.Component, b.container);
  });
  expect(a.container.innerHTML).toBe("<span>a</span>");
  expect(b.container.innerHTML).toBe("<span>b</span>");

  a.view.name = "a2";
  await act(async () => provider.render(a.Component, a.container));
  expect(a.container.innerHTML).toBe("<span>a2</span>");
  expect(a.onRender).toHaveBeenCalledTimes(2);
  expect(b.onRender).toHaveBeenCalledTimes(1);

  await unmount();
});

test("removing a node view unmounts it, even if its dom is detached", async () => {
  const { provider, unmount } = await mountPortals();
  const a = createView("a");
  const b = createView("b");

  await act(async () => {
    provider.render(a.Component, a.container);
    provider.render(b.Component, b.container);
  });
  await act(async () => provider.remove(a.container));

  expect(a.onUnmount).toHaveBeenCalledTimes(1);
  expect(b.onUnmount).not.toHaveBeenCalled();

  await unmount();
  expect(b.onUnmount).toHaveBeenCalledTimes(1);
});

test("a node view that throws doesn't unmount the others", async () => {
  const { provider, unmount } = await mountPortals();
  const a = createView("a");
  const b = createView("b");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const reported = new Promise((resolve) =>
    process.once("uncaughtException", resolve)
  );

  await act(async () => {
    provider.render(a.Component, a.container);
    provider.render(b.Component, b.container);
  });
  a.view.throws = true;
  await act(async () => provider.render(a.Component, a.container));

  expect(a.container.textContent).toBe("Failed to render: failed");
  expect(b.container.innerHTML).toBe("<span>b</span>");
  expect(await reported).toMatchObject({ message: "failed" });

  await unmount();
});
