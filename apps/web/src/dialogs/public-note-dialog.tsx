import { useEffect, useState } from "react";
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { useEditorStore } from "../stores/editor-store";
import { useEditorManager } from "../components/editor/manager";
import { db } from "../common/db";
import { publicationRequest, suggestedPublicName, type Publication } from "../common/public-journal";
import { showToast } from "../utils/toast";
import { ConfirmDialog } from "./confirm";

function noteText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks = new Set(["P","DIV","H1","H2","H3","H4","H5","H6","LI","BLOCKQUOTE","PRE","TR"]);
  function visit(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (!(node instanceof Element)) return "";
    if (["SCRIPT","STYLE","IFRAME","IMG","VIDEO","AUDIO"].includes(node.tagName)) return "";
    if (node.tagName === "BR") return "\n";
    const text = Array.from(node.childNodes).map(visit).join("");
    return blocks.has(node.tagName) ? text + "\n" : text;
  }
  return Array.from(doc.body.childNodes).map(visit).join("").replace(/\n{3,}/g, "\n\n").trim();
}

async function noteRequest(method: "GET" | "POST" | "DELETE", noteId: string,
  body?: { title: string; text: string; publicName: string; replaceJournal: boolean }) {
  const state = await db.appoSync.getState();
  if (!state?.token || state.owner || state.accessRevoked) throw Error("Accedi al quaderno online come proprietario.");
  const response = await fetch("/api/spaces/" + encodeURIComponent(state.space || "main") +
    "/notes/" + encodeURIComponent(noteId) + "/publication", {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + state.token, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify({ ...body, confirmPublic: true }) : undefined
  });
  if (response.status === 409) throw Error("Indirizzo già utilizzato. Scegline un altro.");
  if (response.status === 400) throw Error("Controlla l’indirizzo e la lunghezza della nota.");
  if (!response.ok) throw Error("Pubblicazione non riuscita.");
  return response.json() as Promise<{ publication?: Publication | null }>;
}

export function showActiveNotePublication() {
  const session = useEditorStore.getState().getActiveSession();
  if (!session || (session.type !== "default" && session.type !== "readonly")) {
    showToast("error", "Apri e salva una nota prima di pubblicarla.");
    return;
  }
  const editor = useEditorManager.getState().getEditor(session.id)?.editor;
  if (!editor) { showToast("error", "Apri una nota prima di pubblicarla."); return; }
  void PublicNoteDialog.show({ noteId: session.note.id, title: session.note.title || "Senza titolo",
    text: noteText(editor.getContent()) });
}

const PublicNoteDialog = DialogManager.register(function PublicNoteDialog(
  { noteId, title, text, onClose }: BaseDialogProps<boolean> & { noteId: string; title: string; text: string }
) {
  const [publication, setPublication] = useState<Publication | null>();
  const [legacy, setLegacy] = useState<Publication | null>();
  const [name, setName] = useState(suggestedPublicName(title));
  const [replace, setReplace] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    noteRequest("GET", noteId).then(r => {
      setPublication(r.publication || null);
      const existing = r.publication?.path.match(/^\/p\/([a-z0-9-]+)$/)?.[1];
      if (existing) setName(existing);
    }).catch(e => setError(e.message));
    publicationRequest("GET").then(r => setLegacy(r.publication || null)).catch(() => undefined);
  }, [noteId]);

  const legacyName = legacy?.path.match(/^\/p\/([a-z0-9-]+)$/)?.[1];
  const valid = name.length >= 3 && name.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
  async function publish() {
    if (!consent || !valid) return;
    setBusy(true); setError("");
    try {
      const r = await noteRequest("POST", noteId, { title, text, publicName: name, replaceJournal: replace });
      setPublication(r.publication || null);
      if (replace) setLegacy(null);
      setReplace(false); setConsent(false);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError("");
    try { await noteRequest("DELETE", noteId); setPublication(null); setConsent(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function removeLegacy() {
    if (!(await ConfirmDialog.show({
      title: "Rimuovere la pubblicazione del quaderno?",
      message: "Il vecchio link al quaderno smetterà di funzionare.",
      positiveButtonText: "Rimuovi", negativeButtonText: "Annulla"
    }))) return;
    setBusy(true); setError("");
    try { await publicationRequest("DELETE"); setLegacy(null); setReplace(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <Dialog isOpen title="Pubblica la nota" width={560} onClose={() => onClose(false)}
    negativeButton={{ text: "Chiudi", onClick: () => onClose(false) }}>
    <Text sx={{ display: "block", mb: 2 }}>Nota selezionata · {title}</Text>
    <Box sx={{ maxHeight: "32vh", overflowY: "auto", border: "1px solid", borderColor: "border", p: 2, mb: 3 }}>
      <Text sx={{ fontWeight: "bold" }}>{title}</Text>
      <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</div>
    </Box>
    {publication && <Box sx={{ mb: 3, overflowWrap: "anywhere" }}>
      <a href={publication.path} target="_blank" rel="noopener noreferrer">{location.origin + publication.path}</a>
      <Flex sx={{ gap: 2, mt: 2, flexWrap: "wrap" }}>
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(location.origin + publication.path)
          .catch(() => setError("Seleziona e copia il link mostrato."))}>Copia link</Button>
        <Button variant="secondary" disabled={busy} onClick={remove}>Rimuovi pubblicazione</Button>
      </Flex>
    </Box>}
    {legacyName && !publication && <label style={{ display: "flex", gap: 8, marginBottom: 12 }}>
      <input type="checkbox" checked={replace} onChange={e => {
        setReplace(e.target.checked); setConsent(false);
        setName(e.target.checked ? legacyName : suggestedPublicName(title));
      }} />
      <span>Riutilizza /p/{legacyName} e sostituisci la precedente pubblicazione del quaderno con questa nota.</span>
    </label>}
    {legacy && <Box sx={{ mb: 3 }}>
      <Text sx={{ display: "block" }}>È ancora attiva una pubblicazione del quaderno completo.</Text>
      <Button variant="secondary" disabled={busy} onClick={removeLegacy}>Rimuovi pubblicazione del quaderno</Button>
    </Box>}
    <label>Nome dell’indirizzo pubblico
      <input aria-label="Nome dell’indirizzo pubblico" value={name} maxLength={60}
        disabled={replace} onChange={e => { setName(e.target.value); setConsent(false); setError(""); }}
        onBlur={() => { if (name.trim()) setName(suggestedPublicName(name)); }}
        style={{ display: "block", width: "100%", boxSizing: "border-box", padding: 8, marginTop: 4 }} />
    </label>
    <Text variant="subBody" sx={{ display: "block", mt: 1 }}>
      La proposta iniziale deriva dal titolo della nota.
    </Text>
    <Button variant="secondary" mt={1} disabled={replace} onClick={() => {
      setName(suggestedPublicName(title)); setConsent(false); setError("");
    }}>Proponi dal titolo</Button>
    <Text sx={{ display: "block", overflowWrap: "anywhere", my: 2 }}>{location.origin}/p/{name}</Text>
    <label style={{ display: "flex", gap: 8 }}>
      <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
      <span>Confermo che il testo di questa nota sarà pubblico e accessibile a chiunque.</span>
    </label>
    <Button variant="accent" mt={3} disabled={!consent || !valid || busy || publication === undefined} onClick={publish}>
      {publication || replace ? "Aggiorna pubblicazione" : "Pubblica nota"}
    </Button>
    {error && <Text variant="error" role="alert" sx={{ display: "block", mt: 2 }}>{error}</Text>}
  </Dialog>;
});
