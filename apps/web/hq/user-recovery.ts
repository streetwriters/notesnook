import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import Encryption from "../../../packages/crypto/src/encryption";
import Decryption from "../../../packages/crypto/src/decryption";
import { accountSalt } from "../src/interfaces/account-salt";
import {
  createKeyBundle,
  deriveAccountKeys,
  deriveRecoveryKeys,
  generateDataKey,
  generateRecoveryKey,
  openKeyBundle,
  randomBytes,
  rewrapKeyBundle,
  toBase64
} from "../../../packages/core/src/api/appo-sync/keys";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = element<HTMLFormElement>("user-recovery");
const field = (id: string) => element<HTMLInputElement>(id).value;
const message = element<HTMLElement>("message");
const submit = element<HTMLButtonElement>("submit");
const fragment = new URLSearchParams(location.hash.slice(1));
const verifiedEmail = fragment.get("email") || "";
const activating = fragment.get("activate") === "1";
const resetToken = fragment.get("reset") || "";
element<HTMLInputElement>("email").value = verifiedEmail;
if (location.hash) history.replaceState(null, "", "/hq?recupera=1");

const emailButton = element<HTMLButtonElement>("email-link");
emailButton.disabled = true;
void fetch("/api/health", { cache: "no-store" }).then(r => r.json()).then(data => {
  emailButton.disabled = !data.mail;
  if (!data.mail && !activating) element<HTMLElement>("mail-status").textContent =
    "Invio email non configurato. Puoi recuperare la password usando la chiave di recupero salvata.";
}).catch(() => {
  element<HTMLElement>("mail-status").textContent = "Servizio email non raggiungibile. Puoi usare la chiave di recupero.";
});

element<HTMLButtonElement>("email-link").onclick = async () => {
  const email = element<HTMLInputElement>("email");
  if (!email.reportValidity()) return;
  const button = element<HTMLButtonElement>("email-link");
  button.disabled = true;
  try {
    await request("auth/recovery-email", "POST", { email: email.value.trim().toLowerCase() });
    message.textContent = "Se l’account è abilitato, riceverai un collegamento. Controlla anche lo spam.";
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Connessione non disponibile. Riprova.";
  } finally {
    button.disabled = false;
  }
};

async function request(path: string, method: string, body: unknown, token?: string) {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  if (!response.ok) {
    if (response.status === 429)
      throw Error("Hai raggiunto il limite di richieste. Attendi prima di riprovare, fino a un’ora.");
    if (path === "auth/recovery-email") {
      if (response.status === 503) throw Error("Il servizio email non è disponibile. Contatta l’amministratore.");
      throw Error("Richiesta non riuscita. Riprova più tardi.");
    }
    if (path === "auth/activate-admin") throw Error("Attivazione non riuscita. Richiedi un nuovo link. Se hai già dei quaderni, usa la chiave di recupero.");
    if (path === "auth/start-over" && response.status === 403)
      throw Error("Collegamento scaduto o già utilizzato. Richiedi una nuova email.");
    throw Error("Email o chiave di recupero non valida, oppure servizio non disponibile.");
  }
  return response.json();
}

const recoveryForm = element<HTMLFormElement>("user-recovery");
const freshForm = element<HTMLFormElement>("start-over");
const consent = element<HTMLInputElement>("confirm-loss");
const resetSubmit = element<HTMLButtonElement>("reset-submit");
const instructions = element<HTMLElement>("reset-instructions");
element<HTMLButtonElement>("show-start-over").onclick = () => {
  recoveryForm.hidden = true;
  freshForm.hidden = false;
  message.textContent = "";
  const ready = Boolean(verifiedEmail && resetToken);
  instructions.textContent = ready
    ? "Account verificato tramite il collegamento inviato a " + verifiedEmail + "."
    : "Per verificare la tua identità, richiedi prima il collegamento via email.";
  resetSubmit.disabled = !ready || !consent.checked;
  if (!ready) {
    element<HTMLInputElement>("fresh-password").disabled = true;
    element<HTMLInputElement>("fresh-repeat").disabled = true;
    consent.disabled = true;
  } else element<HTMLInputElement>("fresh-password").focus();
};
consent.onchange = () => { resetSubmit.disabled = !resetToken || !consent.checked; };
element<HTMLButtonElement>("back-recovery").onclick = () => {
  freshForm.hidden = true;
  recoveryForm.hidden = false;
  message.textContent = "";
};
freshForm.onsubmit = async (event) => {
  event.preventDefault();
  const password = field("fresh-password");
  if (!resetToken || !verifiedEmail || (!activating && !consent.checked)) return;
  if (password.length < 10 || password !== field("fresh-repeat")) {
    message.textContent = "Le password devono coincidere e avere almeno 10 caratteri.";
    return;
  }
  resetSubmit.disabled = true;
  message.textContent = "Preparazione delle nuove chiavi sul dispositivo…";
  try {
    const sodium = new Sodium();
    await sodium.initialize();
    const storage = {
      hash: (value: string, salt: string) => Password.hash(sodium, value, accountSalt(salt)),
      encrypt: (key: Parameters<typeof Encryption.encrypt>[1], value: string) =>
        Encryption.encrypt(sodium, key, value, "text", "base64")
    } as unknown as Parameters<typeof createKeyBundle>[0];
    const salt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(storage, verifiedEmail, password, salt);
    const recoveryKey = generateRecoveryKey();
    const recovery = await deriveRecoveryKeys(recoveryKey);
    const keyBundle = await createKeyBundle(storage, generateDataKey(), keys.encKey, recovery.encKey);
    await request(activating ? "auth/activate-admin" : "auth/start-over", "POST", {
      username: verifiedEmail, resetToken, confirmDataLoss: !activating, salt,
      authKey: keys.authKey, recoveryAuthKey: recovery.authKey, keyBundle
    });
    freshForm.reset();
    freshForm.hidden = true;
    element<HTMLElement>("fresh-result").hidden = false;
    element<HTMLElement>("new-key").textContent = recoveryKey;
    element<HTMLButtonElement>("download-new-key").onclick = () => {
      const url = URL.createObjectURL(new Blob([recoveryKey + "\n"], { type: "text/plain" }));
      const link = document.createElement("a");
      link.href = url; link.download = "appojournal-chiave-recupero.txt"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    message.textContent = activating ? "Password impostata. Scarica la chiave e accedi al pannello." : "Nuovo diario creato. Conserva la chiave e accedi con la nuova password.";
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Operazione non riuscita.";
    resetSubmit.disabled = !activating && !consent.checked;
  }
};

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = field("email").trim().toLowerCase();
  const password = field("password");
  if (password.length < 10 || password !== field("repeat")) {
    message.textContent = "Le password devono coincidere e avere almeno 10 caratteri.";
    return;
  }
  submit.disabled = true;
  message.textContent = "Verifica in corso…";
  let token: string | undefined;
  try {
    const recovery = await deriveRecoveryKeys(field("recovery-key"));
    const result = await request("auth/recover", "POST", {
      username, recoveryAuthKey: recovery.authKey
    });
    token = result.token;
    const sodium = new Sodium();
    await sodium.initialize();
    const storage = {
      hash: async (value: string, salt: string) => Password.hash(sodium, value, accountSalt(salt)),
      encrypt: async (key: Parameters<typeof Encryption.encrypt>[1], value: string) =>
        Encryption.encrypt(sodium, key, value, "text", "base64"),
      decrypt: async (key: Parameters<typeof Decryption.decrypt>[1], value: Parameters<typeof Decryption.decrypt>[2]) =>
        Decryption.decrypt(sodium, key, value, "text")
    } as unknown as Parameters<typeof openKeyBundle>[0];
    const { dataKey } = await openKeyBundle(storage, result.keyBundle, recovery.encKey, "recovery");
    const newSalt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(storage, username, password, newSalt);
    await request("account/password", "PUT", {
      recoveryAuthKey: recovery.authKey,
      newSalt,
      newAuthKey: keys.authKey,
      newKeyBundle: await rewrapKeyBundle(storage, result.keyBundle, dataKey, keys.encKey)
    }, token);
    form.reset();
    message.textContent = "Password aggiornata. Puoi tornare al diario e accedere con la nuova password.";
    submit.hidden = true;
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Recupero non riuscito.";
  } finally {
    if (token) await request("auth/logout", "POST", {}, token).catch(() => undefined);
    submit.disabled = false;
  }
});

if (activating && verifiedEmail && resetToken) {
  form.hidden = true;
  freshForm.hidden = false;
  freshForm.querySelector("h1")!.textContent = "Imposta la password amministratore";
  freshForm.querySelectorAll("p, label[for=confirm-loss]").forEach(node => (node as HTMLElement).hidden = true);
  instructions.hidden = false;
  instructions.textContent = verifiedEmail + " · Scegli almeno 10 caratteri.";
  consent.required = false;
  consent.closest("label")!.hidden = true;
  element<HTMLElement>("back-recovery").hidden = true;
  resetSubmit.textContent = "Salva password";
  resetSubmit.disabled = false;
  const link = document.querySelector<HTMLAnchorElement>("#fresh-result a")!;
  link.href = "/hq";
  link.textContent = "Accedi al pannello";
} else if (location.search.includes("admin=1") && !resetToken) {
  form.querySelector("h1")!.textContent = "Accesso amministratore";
  form.querySelector("p")!.textContent = "Inserisci la tua email per ricevere un link personale valido 30 minuti.";
  form.querySelectorAll("label[for=recovery-key],label[for=password],label[for=repeat],#recovery-key,#password,#repeat,#submit,#show-start-over").forEach(n => {
    (n as HTMLElement).hidden=true;
    if(n instanceof HTMLInputElement) n.required=false;
  });

  form.addEventListener("submit",e=>{ e.stopImmediatePropagation(); e.preventDefault(); emailButton.click(); },true);
}
