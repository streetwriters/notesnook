import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  escapeHtml, htmlToMarkdown, IMAGE_LIMIT, makeShareImage, portableHtml,
  shareFilename, type ShareFormat
} from "./note-share";
import "./note-share.css";

export type NoteShareSnapshot = { title: string; text: string; html: string };

type Props = { note: NoteShareSnapshot; onClose: () => void };

const formats: { value: ShareFormat; label: string; ext: string; mime: string }[] = [
  { value: "text", label: "Testo", ext: "txt", mime: "text/plain" },
  { value: "markdown", label: "Markdown", ext: "md", mime: "text/markdown" },
  { value: "html", label: "HTML", ext: "html", mime: "text/html" },
  { value: "image", label: "Immagine PNG", ext: "png", mime: "image/png" }
];

export function NoteShareDialog({ note, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLTextAreaElement>(null);
  const [format, setFormat] = useState<ShareFormat>("text");
  const original = useMemo(() => [note.title, note.text].filter(Boolean).join("\n\n"), [note]);
  const [text, setText] = useState(original);
  const [selection, setSelection] = useState("");
  const [image, setImage] = useState<{ blob: Blob; url: string }>();
  const [imageError, setImageError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    if (element?.showModal) element.showModal();
    else element?.setAttribute("open", "");
    return () => {
      element?.close?.();
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    setImage(undefined);
    setImageError("");
    if (format !== "image") return;
    let cancelled = false;
    let url: string | undefined;
    makeShareImage(text).then((blob) => {
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch((e: Error) => {
      if (!cancelled) setImageError(e.message);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [format, text]);

  const output = useMemo(() => {
    if (format === "text" || format === "image") return text;
    const changed = text !== original;
    if (format === "markdown") {
      if (changed) return text.replace(/([\\`*_[\]<>#])/g, "\\$1");
      return (note.title ? "# " + note.title.replace(/([\\`*_[\]<>#])/g, "\\$1") + "\n\n" : "") +
        htmlToMarkdown(note.html);
    }
    const body = changed
      ? text.split("\n").map((line) => "<p>" + escapeHtml(line) + "</p>").join("\n")
      : (note.title ? "<h1>" + escapeHtml(note.title) + "</h1>\n" : "") + portableHtml(note.html);
    return '<!doctype html>\n<html lang="it"><head><meta charset="utf-8"><title>' +
      escapeHtml(changed ? "Nota" : note.title || "Nota") + "</title></head><body>\n" + body + "\n</body></html>";
  }, [format, text, original, note]);

  const config = formats.find((item) => item.value === format)!;
  const safeTitle = text === original ? note.title : "";
  const filename = shareFilename(safeTitle || "Nota", config.ext);
  const blob = format === "image" ? image?.blob : new Blob([output], { type: config.mime + ";charset=utf-8" });
  const file = blob ? new File([blob], filename, { type: config.mime }) : undefined;
  let nativeAvailable = typeof navigator.share === "function" && format === "text";
  if (file && typeof navigator.share === "function" && navigator.canShare) {
    try { nativeAvailable = nativeAvailable || navigator.canShare({ files: [file] }); } catch { /* browser senza file */ }
  }

  async function copy() {
    try {
      if (format === "image") {
        if (!image || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write)
          throw Error("Per questa immagine usa Scarica o il menu di condivisione.");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      } else {
        if (!navigator.clipboard?.writeText) throw Error("Seleziona il testo e copialo manualmente.");
        await navigator.clipboard.writeText(output);
      }
      setMessage("Copiato negli appunti.");
    } catch (e) {
      preview.current?.focus();
      preview.current?.select();
      setMessage((e as Error).message || "Copia non disponibile. Seleziona il testo manualmente.");
    }
  }

  function download() {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    setMessage("Download richiesto al browser.");
  }

  async function share() {
    try {
      if (format === "text") await navigator.share({ title: safeTitle, text });
      else if (file) await navigator.share({ files: [file], title: safeTitle });
      setMessage("Condivisione completata.");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setMessage("Condivisione non disponibile. Usa Copia o Scarica.");
    }
  }

  const encoded = encodeURIComponent(text);
  const socialAllowed = text.trim().length > 0 && encoded.length <= 1800;
  return createPortal(
    <dialog
      ref={dialog}
      className="appo-share-dialog"
      aria-labelledby="appo-share-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <div className="appo-share-content">
        <div className="appo-share-header">
          <h2 id="appo-share-title">Condividi la nota</h2>
          <button type="button" onClick={onClose} aria-label="Chiudi">×</button>
        </div>
        <p>Modifica la copia o seleziona un estratto. La nota originale resta invariata. Allegati e cronologia sono esclusi.</p>
        <label htmlFor="appo-share-format">Formato</label>
        <select id="appo-share-format" value={format} onChange={(e) => {
          setSelection(""); setFormat(e.target.value as ShareFormat); setMessage("");
        }}>
          {formats.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        {(format === "text" || format === "image") ? <>
          <label htmlFor="appo-share-text">Testo da condividere, modificabile</label>
          <textarea id="appo-share-text" onSelect={e => {
            const field = e.currentTarget;
            setSelection(field.value.slice(field.selectionStart, field.selectionEnd));
          }} ref={preview} value={text} onChange={(e) => {
            setText(e.target.value); setSelection(""); setMessage("");
          }} rows={5} />
          <small>{Array.from(text).length} caratteri</small>
          <div className="appo-share-actions">
            <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{
              const field = preview.current;
              const selected = field?.value.slice(field.selectionStart, field.selectionEnd) || selection;
              if (!selected.trim()) { setMessage("Seleziona prima un passaggio nell’anteprima."); return; }
              setText(selected); setSelection(""); setMessage("Solo il testo selezionato sarà condiviso.");
            }}>Usa selezione</button>
            {text !== original && <button type="button" onClick={()=>{
              setText(original); setSelection(""); setMessage("");
            }}>Ripristina originale</button>}
          </div>
          {format === "image" && <>
            <small>{Array.from(text).length} / {IMAGE_LIMIT} caratteri</small>
            {imageError && <p role="alert">{imageError}</p>}
            {image && <img className="appo-share-image" src={image.url} alt="Anteprima della scheda PNG" />}
          </>}
        </> : <>
          <label htmlFor="appo-share-source">Anteprima del file</label>
          <textarea id="appo-share-source" ref={preview} value={output} readOnly rows={5} />
          <small>Per cambiare il contenuto, modifica prima il testo nel formato Testo.</small>
        </>}
        <div className="appo-share-actions">
          {nativeAvailable && <button type="button" onClick={share} disabled={!text.trim() || !blob}>Condividi…</button>}
          <button type="button" onClick={copy} disabled={!blob || !text.trim()}>Copia</button>
          <button type="button" onClick={download} disabled={!blob || !text.trim()}>Scarica</button>
        </div>
        {format === "text" && <section className="appo-share-social" aria-label="Social">
          <h3>Invia il testo</h3>
          <p>Aprendo un collegamento, il testo viene trasmesso al servizio scelto. Per Facebook e LinkedIn copia il testo e incollalo nel post.</p>
          {socialAllowed ? <div className="appo-share-actions">
            <a href={"mailto:?subject=" + encodeURIComponent(safeTitle || "Nota") + "&body=" + encoded}>Email</a>
            <a href={"https://wa.me/?text=" + encoded} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a href={"https://t.me/share/url?url=&text=" + encoded} target="_blank" rel="noopener noreferrer">Telegram</a>
            {Array.from(text).length <= 280 && <a href={"https://twitter.com/intent/tweet?text=" + encoded} target="_blank" rel="noopener noreferrer">X</a>}
          </div> : <small>Per i collegamenti diretti accorcia il testo oppure copialo negli appunti.</small>}
          <div className="appo-share-actions">
            <a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer">Apri Facebook</a>
            <a href="https://www.linkedin.com/feed/" target="_blank" rel="noopener noreferrer">Apri LinkedIn</a>
          </div>
        </section>}
        <p role="status" aria-live="polite">{message}</p>
      </div>
    </dialog>,
    document.body
  );
}
