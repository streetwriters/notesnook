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

import { i18n } from "@notesnook/intl";

/**
 * Labels for the Appotree-style tree. Italian when the app runs in Italian,
 * English otherwise.
 */
const en = {
  tree: "Tree",
  today: "Today",
  newNote: "Note",
  newFolder: "Folder",
  newSubNote: "New sub-note",
  newSubFolder: "New folder inside",
  noteTitle: "Name of the new note",
  folderTitle: "Name of the new folder",
  rename: "Rename",
  renameTitle: "New name",
  moveToTop: "Move to top level",
  indent: "Move under the item above (Tab)",
  outdent: "Move out one level (Shift+Tab)",
  deleteBranch: "Move to trash with sub-notes",
  search: "Search titles and text…",
  empty: "Your tree is empty. Use + Note or + Folder to start.",
  noResults: "Nothing found.",
  hint: "Drag ⠿ onto a row to nest · Tab / Shift+Tab to indent",
  cantMove: "A folder can only go inside another folder.",
  cantMoveInside: "You can't move an item inside itself.",
  untitled: "Untitled"
};

const it: typeof en = {
  tree: "Albero",
  today: "Oggi",
  newNote: "Nota",
  newFolder: "Cartella",
  newSubNote: "Nuova sottonota",
  newSubFolder: "Nuova cartella dentro",
  noteTitle: "Nome della nuova nota",
  folderTitle: "Nome della nuova cartella",
  rename: "Rinomina",
  renameTitle: "Nuovo nome",
  moveToTop: "Sposta al livello principale",
  indent: "Sposta sotto la voce sopra (Tab)",
  outdent: "Riporta fuori di un livello (Maiusc+Tab)",
  deleteBranch: "Sposta nel cestino con le sottonote",
  search: "Cerca nei titoli e nel testo…",
  empty: "L'albero è vuoto. Usa + Nota o + Cartella per iniziare.",
  noResults: "Nessun risultato.",
  hint: "Trascina ⠿ su una riga per annidare · Tab / Maiusc+Tab per spostare",
  cantMove: "Una cartella può stare solo dentro un'altra cartella.",
  cantMoveInside: "Non puoi spostare un elemento dentro se stesso.",
  untitled: "Senza titolo"
};

export function treeStrings() {
  return (i18n.locale || "").toLowerCase().startsWith("it") ? it : en;
}
