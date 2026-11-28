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

import hotkeys from "hotkeys-js";
import type { Keyboard, KeyEvent } from "../../../app/src/platform";

function toKeyEvent(event: KeyboardEvent): KeyEvent {
  const target = event.target as HTMLElement | null;
  return {
    key: event.key,
    code: event.code,
    keyCode: event.keyCode,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    inEditor: !!target?.closest?.(".editor-container, .ProseMirror"),
    preventDefault: () => event.preventDefault()
  };
}

function isTextInput(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

// The app decides itself which shortcuts fire in text fields (see
// `allowInTextInput`), so hotkeys' own filter lets every event through.
hotkeys.filter = () => true;

export const keyboard: Keyboard = {
  onKeyUp(handler) {
    const listener = (event: KeyboardEvent) => handler(toKeyEvent(event));
    window.addEventListener("keyup", listener);
    return () => window.removeEventListener("keyup", listener);
  },
  register(keys, handler, options = { allowInTextInput: true }) {
    const combo = keys.join(",");
    const listener = (event: KeyboardEvent) => {
      if (options.allowInTextInput === false && isTextInput(event.target))
        return;
      handler(toKeyEvent(event));
    };
    hotkeys(combo, listener);
    return () => hotkeys.unbind(combo, listener);
  }
};
