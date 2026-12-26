/** Esporta soltanto il contenuto della nota aperta, senza allegati o metadati. */
export type ShareFormat = "text" | "markdown" | "html" | "image";

const allowedTags = new Set([
  "p", "br", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em",
  "i", "s", "del", "u", "blockquote", "ul", "ol", "li", "pre", "code", "a", "hr"
]);

function safeHref(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

/** Ricostruisce HTML portabile evitando script, attributi attivi e risorse esterne. */
export function portableHtml(html: string): string {
  const source = new DOMParser().parseFromString(html, "text/html");
  const target = document.implementation.createHTMLDocument("");
  function copy(node: Node, parent: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(target.createTextNode(node.textContent || ""));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    if (["script", "style", "iframe", "object"].includes(tag)) return;
    let destination = parent;
    if (allowedTags.has(tag)) {
      const out = target.createElement(tag);
      if (tag === "a") {
        const href = safeHref(element.getAttribute("href") || "");
        if (href) out.setAttribute("href", href);
      }
      if (tag === "ol" && /^\d{1,5}$/.test(element.getAttribute("start") || ""))
        out.setAttribute("start", element.getAttribute("start")!);
      parent.appendChild(out);
      destination = out;
    }
    for (const child of Array.from(node.childNodes)) copy(child, destination);
  }
  for (const child of Array.from(source.body.childNodes)) copy(child, target.body);
  return target.body.innerHTML;
}

export function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function markdownText(text: string) {
  return text.replace(/([\\`*_[\]<>#])/g, "\\$1");
}

/** Converte gli elementi di formattazione supportati in Markdown. */
export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(portableHtml(html), "text/html");
  function visit(node: Node, depth = 0): string {
    if (node.nodeType === Node.TEXT_NODE) return markdownText(node.textContent || "");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    const inner = () => Array.from(el.childNodes).map((child) => visit(child, depth)).join("");
    if (tag === "pre") return "\n\n```\n" + (el.textContent || "").replace(/```/g, "` ` `") + "\n```\n\n";
    if (tag === "code") return "`" + (el.textContent || "").replace(/`/g, "") + "`";
    if (tag === "ul" || tag === "ol") {
      let index = Number(el.getAttribute("start") || 1);
      return "\n" + Array.from(el.children).map((li) => {
        const content = Array.from(li.childNodes).map((child) => visit(child, depth + 1)).join("").trim();
        return "  ".repeat(depth) + (tag === "ol" ? index++ + ". " : "- ") + content;
      }).join("\n") + "\n";
    }
    const value = inner();
    if (/^h[1-6]$/.test(tag)) return "\n\n" + "#".repeat(Number(tag[1])) + " " + value.trim() + "\n\n";
    switch (tag) {
      case "p": return value + "\n\n";
      case "br": return "\n";
      case "strong": case "b": return "**" + value + "**";
      case "em": case "i": return "*" + value + "*";
      case "s": case "del": return "~~" + value + "~~";
      case "u": return "<u>" + value + "</u>";
      case "a": {
        const href = el.getAttribute("href");
        return href ? "[" + value + "](" + href.replace(/\)/g, "%29") + ")" : value;
      }
      case "blockquote": return "\n\n" + value.trim().split("\n").map((l) => "> " + l).join("\n") + "\n\n";
      case "hr": return "\n\n---\n\n";
      default: return value;
    }
  }
  return Array.from(doc.body.childNodes).map((node) => visit(node)).join("")
    .replace(/\n{3,}/g, "\n\n").trim();
}

export function shareFilename(title: string, extension: string) {
  const name = title.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ").slice(0, 100).replace(/[. ]+$/g, "") || "Nota";
  return name + "." + extension;
}

export const IMAGE_LIMIT = 650;

/** Genera una scheda locale. Se il testo non entra, chiede di accorciarlo. */
export async function makeShareImage(text: string): Promise<Blob> {
  if (Array.from(text).length > IMAGE_LIMIT) throw Error("Per la scheda riduci il testo a 650 caratteri.");
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Impossibile creare la scheda su questo dispositivo.");
  ctx.fillStyle = "#f4f1e8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#174b3e";
  ctx.fillRect(70, 76, 48, 5);
  ctx.font = "700 26px Arial, sans-serif";
  ctx.fillText("APPOJOURNAL", 70, 127);
  ctx.fillStyle = "#18352e";
  let fontSize = 39;
  const wrap = () => {
    ctx.font = fontSize + "px Georgia, serif";
    const result: string[] = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const joined = line ? line + " " + word : word;
        if (ctx.measureText(joined).width <= 920) {
          line = joined;
        } else {
          if (line) result.push(line);
          line = "";
          for (const char of Array.from(word)) {
            if (ctx.measureText(line + char).width > 920) {
              result.push(line);
              line = "";
            }
            line += char;
          }
        }
      }
      result.push(line);
    }
    return result;
  };
  let wrapped = wrap();
  while (wrapped.length * (fontSize * 1.35) > 1030 && fontSize > 25) {
    fontSize -= 2;
    wrapped = wrap();
  }
  if (wrapped.length * (fontSize * 1.35) > 1030)
    throw Error("Il testo occupa troppo spazio nella scheda. Riducilo o scegli un altro formato.");
  let y = 206;
  for (const line of wrapped) {
    ctx.fillText(line, 70, y);
    y += fontSize * 1.35;
  }
  ctx.fillStyle = "#a9b5a8";
  ctx.fillRect(70, 1260, 940, 2);
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(Error("Impossibile creare la scheda.")),
    "image/png"
  ));
}
