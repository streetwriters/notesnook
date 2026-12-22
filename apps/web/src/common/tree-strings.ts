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
  create: "Create",
  save: "Save",
  rootLocation: "At the top level of the journal.",
  inside: "Inside",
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
  untitled: "Untitled",
  more: "More",
  importAppotree: "Import from Appotree (backup .json or .opml)",
  exportOpml: "Export the tree as OPML",
  importPassword: "Password of the Appotree backup",
  importedFolder: "Imported from Appotree",
  imported: "notes imported",
  importFailed: "Could not import the file",
  appo: "APPO",
  appoTitle: "New APPO project",
  appoDescription:
    "Name the project. You get Aspiration, Problem, Project with Actions and Deadlines, Opportunity and a progress journal.",
  appoPrefix: "APPO · ",
  appoTemplate: {
    title: "",
    text: "Which question do I want to tackle? When will I review my decision?",
    children: [
      {
        title: "Aspiration",
        text: "What do I want? Which concrete sign will tell me I got there?"
      },
      {
        title: "Problem",
        text: "What is in my way? Which facts have I seen and which guesses must I check?"
      },
      {
        title: "Project",
        text: "Which test can I run? How will I judge the result?",
        children: [
          { title: "Actions", text: "What is the first step? Who will do it?" },
          {
            title: "Deadlines",
            text: "When do I start? On which day will I check my progress?"
          }
        ]
      },
      {
        title: "Opportunity",
        text: "What has become possible? Who could I involve?"
      },
      {
        title: "Progress journal",
        text: "Date · Forecast · Result · Cost of the choice · Next test"
      }
    ]
  }
};

const it: typeof en = {
  tree: "Albero",
  today: "Oggi",
  newNote: "Nota",
  newFolder: "Cartella",
  newSubNote: "Nuova sottonota",
  newSubFolder: "Nuova cartella dentro",
  create: "Crea",
  save: "Salva",
  rootLocation: "Nel livello principale del quaderno.",
  inside: "Dentro",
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
  untitled: "Senza titolo",
  more: "Altro",
  importAppotree: "Importa da Appotree (backup .json o .opml)",
  exportOpml: "Esporta l'albero in OPML",
  importPassword: "Password del backup di Appotree",
  importedFolder: "Importato da Appotree",
  imported: "note importate",
  importFailed: "Impossibile importare il file",
  appo: "APPO",
  appoTitle: "Nuovo progetto APPO",
  appoDescription:
    "Dai un nome al progetto. Trovi Aspirazione, Problema, Progetto con Azioni e Scadenze, Opportunità e un diario dei progressi.",
  appoPrefix: "APPO · ",
  appoTemplate: {
    title: "",
    text: "Quale domanda voglio affrontare? Quando rivedrò la mia decisione?",
    children: [
      {
        title: "Aspirazione",
        text: "Che cosa desidero? Da quale segnale concreto riconoscerò il risultato?"
      },
      {
        title: "Problema",
        text: "Che cosa mi ostacola? Quali fatti ho osservato e quali ipotesi devo verificare?"
      },
      {
        title: "Progetto",
        text: "Quale prova posso fare? Come valuterò il risultato?",
        children: [
          { title: "Azioni", text: "Qual è il primo passo? Chi lo farà?" },
          {
            title: "Scadenze",
            text: "Quando inizio? In quale giorno verificherò i progressi?"
          }
        ]
      },
      {
        title: "Opportunità",
        text: "Che cosa è diventato possibile? Chi potrei coinvolgere?"
      },
      {
        title: "Diario dei progressi",
        text: "Data · Previsione · Risultato · Costo della scelta · Prossima prova"
      }
    ]
  }
};

export function treeStrings() {
  return (i18n.locale || "").toLowerCase().startsWith("it") ? it : en;
}
