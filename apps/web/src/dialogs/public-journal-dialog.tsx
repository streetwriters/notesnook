import { useEffect, useState } from "react";
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import {
  preparePublicJournal, publicationRequest, suggestedPublicName, Publication, PublicNode, PublicSnapshot
} from "../common/public-journal";
import { ConfirmDialog } from "./confirm";

function PreviewNodes({ nodes }: { nodes: PublicNode[] }) {
  return <>{nodes.map((node, i) => (
    <details key={i} open style={{ margin: "8px 0 8px 10px", overflowWrap: "anywhere" }}>
      <summary>{node.title || "Senza titolo"}</summary>
      {node.text && <div style={{ whiteSpace: "pre-wrap", padding: "6px 0" }}>{node.text}</div>}
      <PreviewNodes nodes={node.children} />
    </details>
  ))}</>;
}

export const PublicJournalDialog = DialogManager.register(function PublicJournalDialog(
  { name, onClose }: BaseDialogProps<boolean> & { name: string }
) {
  const [publication, setPublication] = useState<Publication | null>();
  const [preview, setPreview] = useState<PublicSnapshot>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [publicName, setPublicName] = useState("");

  useEffect(() => {
    publicationRequest("GET").then((r) => setPublication(r.publication || null))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  async function prepare() {
    setBusy(true); setError(""); setConsent(false); setPreview(undefined);
    try {
      setPreview(await preparePublicJournal(name));
      const existing = publication?.path.match(/^\/p\/([a-z0-9]+(?:-[a-z0-9]+)*)$/)?.[1];
      setPublicName(existing || suggestedPublicName(name));
    }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!preview || !consent || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(publicName) ||
        publicName.length < 3 || publicName.length > 60) return;
    setBusy(true); setError("");
    try {
      const result = await publicationRequest("POST", preview, publicName);
      setPublication(result.publication || null);
      setPreview(undefined); setConsent(false);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!(await ConfirmDialog.show({
      title: "Rimuovere il link pubblico?",
      message: "Il link smetterà di funzionare. Le copie già salvate da altre persone possono rimanere.",
      positiveButtonText: "Rimuovi pubblicazione",
      negativeButtonText: "Annulla"
    }))) return;
    setBusy(true); setError("");
    try {
      await publicationRequest("DELETE");
      setPublication(null); setPreview(undefined); setConsent(false);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const link = publication ? location.origin + publication.path : "";
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("Link copiato.");
    } catch {
      setCopyStatus("Copia il link selezionando l’indirizzo qui sopra.");
    }
  }
  return (
    <Dialog isOpen title="Pubblica il quaderno" width={560} onClose={() => onClose(false)}
      negativeButton={{ text: "Chiudi", onClick: () => onClose(false) }}>
      <Text sx={{ display: "block", mb: 2 }}>
        Crea una copia pubblica in sola lettura di «{name}». Chiunque abbia il link potrà leggerla senza accedere.
      </Text>
      <Text variant="subBody" sx={{ display: "block", mb: 2 }}>
        La copia contiene titoli e testo dell’albero. Il testo pubblicato è conservato sul server in chiaro.
        Allegati e formattazione non vengono pubblicati. Gli aggiornamenti richiedono una nuova pubblicazione.
        Puoi scegliere l’indirizzo pubblico nell’anteprima. Se è già utilizzato, scegli un altro nome.
        I vecchi indirizzi continuano a rimandare alla pubblicazione dopo una modifica.
        Per convertire un link precedente, aggiorna la copia pubblica.
      </Text>
      {publication && <Box sx={{ mb: 3, overflowWrap: "anywhere" }}>
        <Text sx={{ display: "block", fontWeight: "bold" }}>Link pubblico attivo</Text>
        <a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
        <Flex sx={{ alignItems: "center", gap: 2, mt: 2, flexWrap: "wrap" }}>
          <Button variant="secondary" onClick={copyLink}>Copia link pubblico</Button>
          <Text role="status">{copyStatus}</Text>
        </Flex>
        <Text variant="subBody" sx={{ display: "block", mt: 1 }}>
          Aggiornato il {new Date(publication.updatedAt).toLocaleString("it-IT")}
        </Text>
        <Button variant="secondary" mt={2} disabled={busy} onClick={remove}>Rimuovi link pubblico</Button>
      </Box>}
      <Button variant="secondary" disabled={busy} onClick={prepare}>
        {preview ? "Ricarica anteprima" : "Prepara anteprima"}
      </Button>
      {preview && <Box sx={{ mt: 3 }}>
        <Text variant="subtitle" sx={{ display: "block" }}>Anteprima pubblica · {preview.title}</Text>
        <label style={{ display: "block", marginTop: 12 }}>
          Indirizzo pubblico
          <input
            aria-label="Nome dell’indirizzo pubblico"
            value={publicName}
            maxLength={60}
            onChange={(e) => { setPublicName(e.target.value); setConsent(false); setError(""); }}
            onBlur={() => { if (publicName.trim()) setPublicName(suggestedPublicName(publicName)); }}
            style={{ display: "block", width: "100%", boxSizing: "border-box", padding: 8, marginTop: 4 }}
          />
        </label>
        <Text variant="subBody" sx={{ display: "block", overflowWrap: "anywhere", mt: 1 }}>
          {location.origin}/p/{publicName}
        </Text>
        <Text variant="subBody">Usa almeno 3 lettere minuscole o numeri, separati da trattini.</Text>
        <Box sx={{ maxHeight: "35vh", overflowY: "auto", border: "1px solid", borderColor: "border", p: 2, my: 2 }}>
          <PreviewNodes nodes={preview.nodes} />
        </Box>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>Confermo la pubblicazione di questi titoli e testi con un indirizzo leggibile e indovinabile da chiunque.</span>
        </label>
        <Button variant="accent" mt={2} disabled={!consent || busy || publicName.length < 3 ||
          publicName.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(publicName)} onClick={publish}>
          {publication ? "Aggiorna copia pubblica" : "Pubblica copia pubblica"}
        </Button>
      </Box>}
      {error && <Text variant="error" sx={{ display: "block", mt: 2 }} role="alert">{error}</Text>}
    </Dialog>
  );
});
