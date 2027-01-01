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

import { Node, mergeAttributes } from "@tiptap/core";
import { hasSameAttributes } from "../../utils/prosemirror.js";
import { getDataAttribute } from "../attachment/index.js";
import { createNodeView } from "../react/index.js";
import { DrawingComponent } from "./component.js";
import { DrawingAttributes } from "./types.js";
import { requestAutoOpen } from "./utils.js";

export interface DrawingOptions {
  HTMLAttributes: Record<string, unknown>;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    drawing: {
      /**
       * Insert a new (empty) drawing block at the current selection.
       */
      insertDrawing: (attrs?: Partial<DrawingAttributes>) => ReturnType;
      /**
       * Update the attributes (scene/preview) of all drawing nodes matching
       * `query`, e.g. after the drawing editor closes.
       */
      updateDrawing: (
        attrs: Partial<DrawingAttributes>,
        options?: {
          query?: (attrs: DrawingAttributes) => boolean;
          preventUpdate?: boolean;
        }
      ) => ReturnType;
    };
  }
}

export const DrawingNode = Node.create<DrawingOptions>({
  name: "drawing",
  content: "",
  marks: "",
  atom: true,
  draggable: true,
  priority: 50,

  addOptions() {
    return {
      HTMLAttributes: {}
    };
  },

  group() {
    return "block";
  },

  addAttributes() {
    return {
      drawing: getDataAttribute("drawing"),
      preview: getDataAttribute("preview")
    };
  },

  parseHTML() {
    return [
      {
        // unknown parsers keep the outer div as-is, so drawings survive
        // round-trips through HTML even without this extension
        tag: "div[data-drawing]"
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes)
    ];
  },

  addNodeView() {
    return createNodeView(DrawingComponent, {
      shouldUpdate: (prev, next) => !hasSameAttributes(prev.attrs, next.attrs)
    });
  },

  addCommands() {
    return {
      insertDrawing:
        (attrs) =>
        ({ commands }) => {
          // a freshly inserted drawing opens the editor right away
          if (!attrs?.drawing) requestAutoOpen();
          return commands.insertContent({
            type: this.name,
            attrs: attrs || {}
          });
        },
      updateDrawing:
        (attrs, options) =>
        ({ state, tr, dispatch }) => {
          const query = options?.query;
          let updated = false;
          state.doc.descendants((node, pos) => {
            if (node.type.name !== this.name) return true;
            if (query && !query(node.attrs as DrawingAttributes)) return true;
            tr.setNodeMarkup(pos, node.type, {
              ...node.attrs,
              ...attrs
            });
            tr.setMeta("preventUpdate", options?.preventUpdate || false);
            updated = true;
            return false;
          });
          if (dispatch && updated) dispatch(tr);
          return updated;
        }
    };
  }
});
