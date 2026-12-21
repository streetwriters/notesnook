import { accountSalt } from "../src/interfaces/account-salt";
import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import { deriveAccountKeys } from "../../../packages/core/src/api/appo-sync/keys";
const el = (id) => document.getElementById(id);
const labels = { pending: "In attesa", active: "Attivo", suspended: "Sospeso" };
let users = [],
  expiry,
  version = 0;
function signIn(message = "") {
  clearTimeout(expiry);
  version++;
  users = [];
  el("rows").replaceChildren();
  el("panel").hidden = el("logout").hidden = true;
  el("login").hidden = false;
  el("message").textContent = message;
  el("password").value = "";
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
  if (!res.ok)
    throw new Error(
      res.status === 429
        ? "Troppi tentativi. Riprova più tardi."
        : res.status === 401 || res.status === 403
        ? "Verifica le credenziali e i permessi di amministratore."
        : "Operazione non riuscita. Riprova."
    );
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
    users.length +
    " account · " +
    users.filter((u) => u.status === "pending").length +
    " in attesa";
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
          new Date(u.createdAt).toLocaleDateString("it-IT")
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
    }
    list.append(row);
  }
  if (!list.children.length)
    list.append(text("div", "Nessun account corrispondente.", "row"));
}
function error(e) {
  el("message").textContent = e.message;
}
async function load() {
  const current = ++version;
  const data = await request("admin/users");
  if (!data || current !== version) return;
  users = data.users.sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending")
  );
  el("login").hidden = true;
  el("message").textContent = "";
  el("panel").hidden = el("logout").hidden = false;
  render();
  clearTimeout(expiry);
  expiry = setTimeout(() => signIn("Sessione scaduta."), 900000);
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
    const panelKey = await panelPassword(
      sodium,
      username,
      el("password").value
    );
    await request("admin/login", "POST", { username, authKey, panelKey });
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
el("search").oninput = el("filter").onchange = render;
window.addEventListener("pagehide", () => signIn());
window.addEventListener("pageshow", (e) => {
  if (e.persisted) load().catch(error);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !el("panel").hidden) load().catch(error);
});

async function panelPassword(sodium, email, password) {
  return (
    await deriveAccountKeys(
      { hash: (pw, s) => Password.hash(sodium, pw, accountSalt(s)) },
      email,
      password,
      "hq-admin-v1"
    )
  ).authKey;
}
let token = new URLSearchParams(location.hash.slice(1)).get("reset");
function recover() {
  el("login").hidden = true;
  el("recover").hidden = false;
  el("message").textContent = "";
  el("mail").value = el("email").value;
  el("password").value = "";
  if (token) {
    el("newFields").hidden = el("newFields").disabled = false;
    el("heading").textContent = "Nuova password per HQ";
    el("hint").textContent =
      "Questa password serve solo per la gestione utenti. La password del diario resta invariata.";
    el("send").textContent = "Salva password";
  }
}
el("forgot").onclick = recover;
el("back").onclick = () => location.replace("/hq");
el("recover").onsubmit = async (e) => {
  e.preventDefault();
  el("send").disabled = true;
  const username = el("mail").value.trim().toLowerCase();
  try {
    if (!token) {
      await request("admin/forgot", "POST", { username });
      el("message").textContent =
        "Se l’indirizzo è abilitato, riceverai un link valido per 15 minuti. Controlla anche lo spam.";
      return;
    }
    if (el("newPass").value !== el("repeat").value)
      throw Error("Le password non coincidono.");
    const sodium = new Sodium();
    await sodium.initialize();
    const panelKey = await panelPassword(sodium, username, el("newPass").value);
    await request("admin/reset", "POST", { username, panelKey, token }).catch(
      () => {
        throw Error(
          "Controlla l’email o richiedi un nuovo link. Il link potrebbe essere scaduto."
        );
      }
    );
    token = null;
    el("recover").reset();
    el("recover").hidden = true;
    el("newFields").hidden = el("newFields").disabled = true;
    el("email").value = username;
    signIn("Password aggiornata. Accedi al pannello con la nuova password.");
    el("heading").textContent = "Recupera l’accesso";
    el("send").textContent = "Invia link";
    el("hint").textContent = "Inserisci l’email amministratore.";
  } catch (e) {
    error(e);
  } finally {
    el("send").disabled = false;
  }
};
if (token) {
  history.replaceState(null, "", "/hq");
  recover();
} else load().catch((e) => signIn(e.message));
