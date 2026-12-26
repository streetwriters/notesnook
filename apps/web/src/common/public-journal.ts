import { buildOpml } from "./appotree-io";
import { db } from "./db";
import { flushPendingSaves } from "../utils/pending-saves";

export type PublicNode = { title: string; text: string; children: PublicNode[] };
export type PublicSnapshot = { title: string; nodes: PublicNode[] };
export type Publication = { path: string; updatedAt: number };

export function suggestedPublicName(title: string) {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "") || "quaderno";
}

/** Prepare exactly the plain text that will be visible to anyone with the link. */
export async function preparePublicJournal(title: string): Promise<PublicSnapshot> {
  await flushPendingSaves();
  const xml = new DOMParser().parseFromString(await buildOpml(title), "application/xml");
  if (xml.querySelector("parsererror")) throw Error("Impossibile preparare l’anteprima.");
  let count = 0;
  function nodes(parent: Element, depth: number): PublicNode[] {
    if (depth > 20) throw Error("L’albero supera la profondità pubblicabile.");
    return Array.from(parent.children).filter((el) => el.localName === "outline").map((el) => {
      if (++count > 1000) throw Error("Il quaderno supera il limite di 1.000 nodi.");
      const children = Array.from(el.children).some((c) => c.localName === "outline");
      return {
        title: el.getAttribute("text") || "",
        text: el.getAttribute("_note") || "",
        children: children ? nodes(el, depth + 1) : []
      };
    });
  }
  const body = xml.querySelector("body");
  if (!body) throw Error("Impossibile leggere l’albero.");
  const snapshot = { title, nodes: nodes(body, 1) };
  if (new TextEncoder().encode(JSON.stringify(snapshot)).length > 750000)
    throw Error("Il testo supera il limite di pubblicazione di 750 KB.");
  return snapshot;
}

export async function publicationRequest(
  method: "GET" | "POST" | "DELETE", snapshot?: PublicSnapshot, publicName?: string
): Promise<{ publication?: Publication | null }> {
  const state = await db.appoSync.getState();
  if (!state?.token || state.owner || state.accessRevoked)
    throw Error("Accedi al quaderno online come proprietario.");
  const response = await fetch("/api/spaces/" + encodeURIComponent(state.space || "main") + "/publication", {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + state.token, ...(snapshot ? { "Content-Type": "application/json" } : {}) },
    body: snapshot ? JSON.stringify({ ...snapshot, confirmPublic: true, confirmSemantic: true, publicName }) : undefined
  });
  if (!response.ok) {
    if (response.status === 404) throw Error("Salva prima il quaderno online.");
    if (response.status === 409) throw Error("Questo indirizzo è già stato utilizzato. Scegline un altro.");
    if (response.status === 400) throw Error("Il quaderno supera i limiti di pubblicazione.");
    throw Error("Operazione non riuscita. Riprova.");
  }
  return response.json();
}
