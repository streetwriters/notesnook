import { TextSelection, type Editor } from "@notesnook/editor";

const sections = ["Aspirazione", "Problema", "Progetto", "Opportunità"];

/** Insert the four sections at the cursor without replacing selected text. */
export function insertAppoTemplate(editor: Editor) {
  if (!editor.isEditable) return;
  const position = editor.state.selection.to;
  const content = sections.flatMap((section) => [
    {
      type: "paragraph",
      content: [{ type: "text", text: section, marks: [{ type: "bold" }] }]
    },
    { type: "paragraph" }
  ]);

  editor
    .chain()
    .focus()
    .insertContentAt(position, content)
    .command(({ tr }) => {
      let placed = false;
      tr.doc.nodesBetween(Math.max(0, position - 1), tr.doc.content.size, (node, pos) => {
        if (placed) return false;
        if (node.type.name === "paragraph" && node.textContent.endsWith(sections[0])) {
          const next = pos + node.nodeSize;
          const following = tr.doc.resolve(next).nodeAfter;
          if (following?.type.name === "paragraph" && !following.content.size) {
            tr.setSelection(TextSelection.create(tr.doc, next + 1));
            placed = true;
          }
        }
        return true;
      });
      return true;
    })
    .run();
}
