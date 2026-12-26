// Root is a container, not a folder. A top-level folder is level one.
export const MAX_FOLDER_LEVEL = 10;
export function checkFolderLevel(level: number) {
  if (level > MAX_FOLDER_LEVEL)
    throw Error("Puoi avere fino a 10 livelli di cartelle. Scegli una cartella più in alto.");
}
type Branch = { folder?: boolean; children: Branch[] };
export function checkImportedFolders(nodes: Branch[], depth = 0) {
  for (const node of nodes) {
    // The importer treats all descendants of a note as notes.
    if (!node.folder) continue;
    checkFolderLevel(depth + 1);
    checkImportedFolders(node.children, depth + 1);
  }
}
export async function checkFolderMove(depth: number, id: string,
  children: (ids: string[]) => Promise<{id:string}[]>) {
  let level = [id];
  while (level.length) {
    checkFolderLevel(++depth);
    level = (await children(level)).map(row => row.id);
  }
}
