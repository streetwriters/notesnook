import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import Encryption from "../../../packages/crypto/src/encryption";
import { accountSalt } from "../src/interfaces/account-salt";
import {
  createKeyBundle, deriveAccountKeys, deriveRecoveryKeys, generateDataKey,
  generateRecoveryKey, randomBytes, toBase64
} from "../../../packages/core/src/api/appo-sync/keys";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (id: string) => element<HTMLInputElement>(id).value;
const message = element<HTMLElement>("message");
const form = element<HTMLFormElement>("registration");
const send = element<HTMLButtonElement>("send-code");
const submit = element<HTMLButtonElement>("submit");
const email = element<HTMLInputElement>("email");
const fragment = new URLSearchParams(location.hash.slice(1));
email.value = fragment.get("email") || "";
if (location.hash) history.replaceState(null, "", "/hq?registrati=1");
let codeSentTo = "";

async function post(path: string, body: unknown) {
  const response = await fetch("/api/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store"
  });
  const data = await response.json() as { error?: string; token?: string; required?: boolean };
  if (!response.ok) {
    const errors: Record<string, string> = {
      invite_required: "L’invito non è più disponibile. Contatta l’amministratore.",
      registration_unavailable: "Account o invito non disponibile. Contatta l’amministratore.",
      username_taken: "Questo account esiste già.",
      wrong_email_code: "Codice errato.",
      email_code_expired: "Codice scaduto. Richiedine un altro.",
      too_many_attempts: "Troppi tentativi. Riprova più tardi."
    };
    throw Error(errors[data.error || ""] || "Operazione non riuscita. Riprova.");
  }
  return data;
}
email.oninput = () => {
  if (email.value.trim().toLowerCase() !== codeSentTo) {
    codeSentTo = "";
    element<HTMLInputElement>("code").value = "";
  }
};
send.onclick = async () => {
  if (!email.reportValidity()) return;
  const address = email.value.trim().toLowerCase();
  send.disabled = true;
  try {
    const result = await post("auth/email-code", { email: address });
    if (!result.required) throw Error("Verifica email non disponibile. Contatta l’amministratore.");
    codeSentTo = address;
    message.textContent = "Codice inviato. Controlla anche la cartella spam.";
    element<HTMLInputElement>("code").focus();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Invio non riuscito.";
  } finally { send.disabled = false; }
};
form.onsubmit = async (event) => {
  event.preventDefault();
  const username = email.value.trim().toLowerCase();
  const password = field("password");
  if (codeSentTo !== username) {
    message.textContent = "Richiedi prima il codice di verifica.";
    return;
  }
  if (password.length < 10 || password !== field("repeat")) {
    message.textContent = "Le password devono coincidere e avere almeno 10 caratteri.";
    return;
  }
  submit.disabled = send.disabled = true;
  message.textContent = "Creazione delle chiavi sul dispositivo…";
  try {
    const sodium = new Sodium();
    await sodium.initialize();
    const storage = {
      hash: (value: string, salt: string) => Password.hash(sodium, value, accountSalt(salt)),
      encrypt: (key: Parameters<typeof Encryption.encrypt>[1], value: string) =>
        Encryption.encrypt(sodium, key, value, "text", "base64")
    } as unknown as Parameters<typeof createKeyBundle>[0];
    const salt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(storage, username, password, salt);
    const recoveryKey = generateRecoveryKey();
    const recovery = await deriveRecoveryKeys(recoveryKey);
    const keyBundle = await createKeyBundle(storage, generateDataKey(), keys.encKey, recovery.encKey);
    const result = await post("auth/register", {
      username, salt, authKey: keys.authKey, recoveryAuthKey: recovery.authKey,
      keyBundle, emailCode: field("code"), inviteOnly: true
    });
    if (!result.token) throw Error("Attivazione non completata. Contatta l’amministratore.");
    // The setup page does not need to retain the temporary sign-in session.
    await fetch("/api/auth/logout", {
      method: "POST", headers: { Authorization: "Bearer " + result.token },
      cache: "no-store"
    }).catch(() => undefined);
    form.reset();
    form.hidden = true;
    element<HTMLElement>("recovery").hidden = false;
    element<HTMLElement>("key").textContent = recoveryKey;
    message.textContent = "Account attivato. Conserva la chiave prima di accedere.";
    element<HTMLButtonElement>("download-key").onclick = () => {
      const url = URL.createObjectURL(new Blob([recoveryKey + "\n"], { type: "text/plain" }));
      const link = document.createElement("a");
      link.href = url; link.download = "appojournal-chiave-recupero.txt"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    element<HTMLInputElement>("saved").onchange = (event) => {
      element<HTMLElement>("open-app").hidden = !(event.target as HTMLInputElement).checked;
    };
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Creazione non riuscita.";
  } finally { submit.disabled = send.disabled = false; }
};
