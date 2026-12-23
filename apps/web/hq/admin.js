import { accountSalt } from "../src/interfaces/account-salt";
import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import { deriveAccountKeys } from "../../../packages/core/src/api/appo-sync/keys";
import { encryptBackup } from "./backup-crypto.mjs";
import { APPO_VERSION, appoCodename } from "../src/common/appo-version";
const el = (id) => document.getElementById(id);
el("release-label").textContent = "Appojournal v" + APPO_VERSION + " · " + appoCodename();
const labels = { pending: "In attesa", active: "Attivo", suspended: "Sospeso" };
let users = [],
  expiry,
  version = 0;
function signIn(message = "") {
  clearTimeout(expiry);
  version++;
  users = [];
  el("rows").replaceChildren();
  el("invite-list").replaceChildren();
  el("invite-email").value = "";
  el("invite-message").textContent = "";
  el("users-message").textContent = "";
  el("summary").textContent = "";
  el("backup-list").replaceChildren();
  el("backup-run").replaceChildren();
  el("backup-selected").textContent = "Seleziona un backup da scaricare.";
  el("panel").hidden = el("logout").hidden = true;
  el("login").hidden = false;
  el("message").textContent = message;
  el("password").value = "";
  el("backup-password").value = el("backup-confirm").value = "";
}
async function request(path, method = "GET", body) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "X-HQ-Panel": "1", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "same-origin"
  });
  if (res.status === 401 && path === "admin/users") {
    signIn();
    return null;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const messages = {
      account_exists: "Questa email è già associata a un account. Cercalo nell’elenco per gestirlo.",
      email_unavailable: "Il servizio email non è disponibile. Controlla la configurazione Resend.",
      invalid_email: "Inserisci un indirizzo email valido.",
      invite_missing: "L’invito non esiste più. Aggiorna l’elenco."
    };
    const failure = new Error(
      messages[data.error] || (res.status === 429
        ? "Troppi tentativi. Riprova più tardi."
        : res.status === 401 || res.status === 403
        ? "Verifica la sessione e i permessi di amministratore."
        : "Operazione non riuscita. Riprova.")
    );
    failure.code = data.error;
    throw failure;
  }
  return res.json();
}
function text(tag, s, cls = "") {
  const node = document.createElement(tag);
  node.textContent = s;
  node.className = cls;
  return node;
}
function render() {
  const list = el("rows");
  list.replaceChildren();
  el("summary").textContent =
    users.length + " account · " +
    users.filter((u) => u.status === "pending").length +
    " in attesa · " + users.filter((u) => u.status === "active").length +
    " attivi · " + users.filter((u) => u.status === "suspended").length + " sospesi";
  for (const u of users) {
    if (
      !u.email.includes(el("search").value.trim().toLowerCase()) ||
      (el("filter").value && el("filter").value !== u.status)
    )
      continue;
    const row = text("div", "", "row"),
      info = text("div", "");
    info.append(
      text("b", u.email),
      text(
        "small",
        (u.isAdmin ? "Amministratore · " : "") +
          "Dal " +
          new Date(u.createdAt).toLocaleDateString("it-IT") +
          " · Quaderni " + u.journals
      )
    );
    row.append(info, text("span", labels[u.status], "badge " + u.status));
    if (!u.isAdmin) {
      const on = u.status !== "active";
      const btn = text(
        "button",
        on ? (u.status === "pending" ? "Approva" : "Riattiva") : "Sospendi",
        on ? "primary" : ""
      );
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await request("admin/users", "PUT", { id: u.id, enabled: on });
          await load();
        } catch (e) {
          error(e);
        } finally {
          btn.disabled = false;
        }
      };
      const del = text("button", "Elimina", "danger");
      del.onclick = async () => {
        if (
          !confirm(
            "Eliminare definitivamente " +
              u.email +
              " e tutti i suoi dati online? L’operazione è irreversibile."
          )
        )
          return;
        del.disabled = true;
        try {
          await request(
            "admin/users?email=" + encodeURIComponent(u.email),
            "DELETE"
          );
          await load();
        } catch (e) {
          error(e);
        } finally {
          del.disabled = false;
        }
      };
      row.append(btn, del);
      if (u.status === "active") {
        const recovery = text("button", "Invia recupero password");
        recovery.disabled = !u.canRecover;
        if (!u.canRecover)
          recovery.title = "L’account non dispone di una chiave di recupero.";
        recovery.onclick = async () => {
          if (!confirm("Inviare a " + u.email + " il collegamento per recuperare la password?")) return;
          recovery.disabled = true;
          try {
            await request("admin/user-recovery", "POST", { id: u.id });
            el("message").textContent = "Email di recupero inviata a " + u.email + ".";
          } catch (e) {
            error(e);
          } finally {
            recovery.disabled = false;
          }
        };
        row.append(recovery);
      }
    }
    list.append(row);
  }
  if (!list.children.length)
    list.append(text("div", "Nessun account corrispondente.", "row"));
}
async function loadInvites() {
  const { invites } = await request("admin/invites");
  const list = el("invite-list");
  list.replaceChildren();
  if (!invites.length) return;
  list.append(text("h3", "Inviti in attesa di registrazione"));
  for (const invite of invites) {
    const row = text("div", "", "row");
    const info = text("div", "");
    info.append(text("b", invite.email), text("small", "In attesa di registrazione"));
    const resend = text("button", "Invia di nuovo");
    const copy = text("button", "Copia collegamento");
    const cancel = text("button", "Revoca invito", "danger");
    copy.onclick = async () => {
      const link = new URL("/hq?registrati=1", location.origin);
      link.hash = new URLSearchParams({ email: invite.email }).toString();
      try {
        await navigator.clipboard.writeText(link.href);
        el("invite-message").textContent = "Collegamento copiato per " + invite.email + ".";
      } catch {
        el("invite-message").textContent = "Copia non disponibile in questo browser. Usa Invia di nuovo.";
      }
    };
    resend.onclick = async () => {
      resend.disabled = true;
      try {
        const result = await request("admin/invites/resend", "POST", { email: invite.email });
        el("invite-message").textContent = result.sent
          ? "Invito inviato a " + invite.email + "."
          : "Invio non riuscito o limite raggiunto. Riprova più tardi.";
      } catch (e) { el("invite-message").textContent = e.message; }
      finally { resend.disabled = false; }
    };
    cancel.onclick = async () => {
      if (!confirm("Revocare l’invito per " + invite.email + "?")) return;
      cancel.disabled = true;
      try {
        await request("admin/invites?email=" + encodeURIComponent(invite.email), "DELETE");
        await loadInvites();
        el("invite-message").textContent = "Invito revocato.";
      } catch (e) { el("invite-message").textContent = e.message; }
      finally { cancel.disabled = false; }
    };
    row.append(info, copy, resend, cancel);
    list.append(row);
  }
}
el("invite-form").onsubmit = async (e) => {
  e.preventDefault();
  const email = el("invite-email").value.trim().toLowerCase();
  const button = el("invite-submit");
  button.disabled = true;
  try {
    const result = await request("admin/invites", "POST", { email });
    el("invite-email").value = "";
    await loadInvites();
    el("invite-message").textContent = result.sent
      ? "Invito inviato a " + email + "."
      : "Invito creato. Email non inviata, puoi riprovare dall’elenco.";
  } catch (e) {
    el("invite-message").textContent = e.message;
    if (e.code === "account_exists") {
      el("search").value = email;
      el("filter").value = "";
      render();
    }
  } finally { button.disabled = false; }
};
function error(e) {
  const target = el("panel").hidden ? "message" : "users-message";
  el(target).textContent = e.message;
}
function showPanel() {
  el("login").hidden = true;
  el("panel").hidden = el("logout").hidden = false;
  el("message").textContent = "";
}
async function load() {
  const current = ++version;
  let data;
  try {
    data = await request("admin/users");
  } catch (e) {
    // Un errore nell'elenco non deve nascondere il comando per gli inviti
    // quando la sessione amministrativa è già stata verificata.
    if (!el("panel").hidden) { error(e); return; }
    throw e;
  }
  if (!data || current !== version) return;
  users = data.users.sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending")
  );
  showPanel();
  el("users-message").textContent = "";
  render();
  loadInvites().catch(() => { el("invite-message").textContent = "Impossibile caricare gli inviti."; });
  loadBackups().catch(backupError);
  clearTimeout(expiry);
  expiry = setTimeout(() => signIn("Sessione scaduta."), 900000);
}
function backupError(e) {
  el("backup-message").textContent = e instanceof Error ? e.message : "Operazione non riuscita.";
}
function backupFilename(timestamp) {
  const parts = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(timestamp));
  const value = (type) => parts.find((part) => part.type === type).value;
  return ["day", "month", "year", "hour", "minute"].map(value).join("-") + ".appobackup";
}
async function loadBackups() {
  const { settings: s, runs } = await request("admin/backups");
  el("backup-enabled").checked = !!s.enabled;
  el("backup-interval").value = String(s.interval_hours);
  el("backup-count").value = String(s.keep_count);
  const date = (n) => n ? new Date(n).toLocaleString("it-IT") : "mai";
  el("backup-status").textContent = "Ultimo backup " + date(s.last_success) +
    " · " + (!s.heartbeat ? "Pianificatore Cloudflare non ancora collegato" :
      Date.now() - s.heartbeat > 7200000 ? "Pianificatore senza risposta dal " + date(s.heartbeat) :
      "Ultimo controllo automatico " + date(s.heartbeat)) +
    (s.last_error ? " · " + s.last_error : "");
  const select = el("backup-run");
  const selected = select.value;
  const list = el("backup-list");
  select.replaceChildren();
  list.replaceChildren();
  const filenames = new Map();
  for (const run of runs) {
    let filename = backupFilename(run.created_at);
    const occurrence = (filenames.get(filename) || 0) + 1;
    filenames.set(filename, occurrence);
    if (occurrence > 1) filename = filename.replace(".appobackup", "-" + occurrence + ".appobackup");
    const option = document.createElement("option");
    option.value = run.id; option.textContent = filename;
    select.append(option);
    const row = text("div", "", "row");
    const name = text("div", "");
    name.append(text("b", filename));
    const button = text("button", "Seleziona");
    button.type = "button";
    button.onclick = () => {
      select.value = run.id;
      el("backup-selected").textContent = "Selezionato " + filename;
      el("backup-submit").disabled = false;
      el("backup-password").focus();
    };
    row.append(name, button);
    list.append(row);
  }
  if (!runs.length) list.append(text("p", "Nessun backup disponibile per ora."));
  select.value = runs.some((run) => run.id === selected) ? selected : "";
  el("backup-selected").textContent = select.value
    ? "Selezionato " + select.selectedOptions[0].textContent : "Seleziona un backup da scaricare.";
  el("backup-submit").disabled = !select.value;
}
el("backup-settings").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await request("admin/backups", "PUT", {
      enabled: el("backup-enabled").checked,
      intervalHours: Number(el("backup-interval").value),
      keepCount: Number(el("backup-count").value)
    });
    await loadBackups();
    el("backup-message").textContent = "Impostazioni salvate.";
  } catch (error) { backupError(error); }
};
el("backup-create").onclick = async () => {
  el("backup-create").disabled = true;
  try {
    await request("admin/backups", "POST", {});
    await loadBackups();
    el("backup-message").textContent = "Backup creato.";
  } catch (error) { backupError(error); }
  finally { el("backup-create").disabled = false; }
};
el("backup-download").onsubmit = async (e) => {
  e.preventDefault();
  const password = el("backup-password").value;
  if (password !== el("backup-confirm").value) return backupError(new Error("Le password non coincidono."));
  const id = el("backup-run").value;
  if (!id) return backupError(new Error("Seleziona un backup."));
  el("backup-submit").disabled = true;
  try {
    const response = await fetch("/api/admin/backups/" + encodeURIComponent(id) + "/download", {
      headers: { "X-HQ-Panel": "1" }, credentials: "same-origin", cache: "no-store"
    });
    if (!response.ok || !response.body) throw new Error("Download non disponibile. Accedi di nuovo o riprova.");
    const blob = await encryptBackup(response.body, password);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = selectBackupFilename();
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    el("backup-message").textContent = "Download cifrato pronto.";
  } catch (error) { backupError(error); }
  finally {
    el("backup-password").value = el("backup-confirm").value = "";
    el("backup-submit").disabled = !el("backup-run").value;
  }
};
function selectBackupFilename() {
  return el("backup-run").selectedOptions[0]?.textContent || "backup.appobackup";
}
el("login").onsubmit = async (e) => {
  e.preventDefault();
  el("submit").disabled = true;
  el("message").textContent = "";
  try {
    const username = el("email").value.trim().toLowerCase();
    const sodium = new Sodium();
    await sodium.initialize();
    const { salt } = await request(
      "auth/params?username=" + encodeURIComponent(username)
    );
    const { authKey } = await deriveAccountKeys(
      { hash: (pw, s) => Password.hash(sodium, pw, accountSalt(s)) },
      username,
      el("password").value,
      salt
    );
    await request("admin/login", "POST", { username, authKey });
    showPanel();
    await load();
  } catch (e) {
    error(e);
  } finally {
    el("password").value = "";
    el("submit").disabled = false;
  }
};
el("logout").onclick = async () => {
  signIn();
  try {
    await request("admin/logout", "POST");
  } catch {
    error(
      new Error("Disconnessione non confermata. Riprova quando sei online.")
    );
  }
};
el("refresh").onclick = () => load().catch(error);
el("add-user").onclick = () => {
  el("invite-card").scrollIntoView({ block: "start" });
  el("invite-email").focus({ preventScroll: true });
};
el("search").oninput = el("filter").onchange = render;
window.addEventListener("pagehide", () => signIn());
window.addEventListener("pageshow", (e) => {
  if (e.persisted) load().catch(error);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !el("panel").hidden) load().catch(error);
});

el("forgot").onclick = () => {
  const email = el("email").value.trim().toLowerCase();
  location.assign("/hq?recupera=1" + (email ? "#email=" + encodeURIComponent(email) : ""));
};
load().catch((e) => signIn(e.message));
