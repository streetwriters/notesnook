import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import Encryption from "../../../packages/crypto/src/encryption";
import { accountSalt } from "../src/interfaces/account-salt";
import {
  createKeyBundle, deriveAccountKeys, deriveRecoveryKeys, generateDataKey,
  generateRecoveryKey, randomBytes, toBase64
} from "../../../packages/core/src/api/appo-sync/keys";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id).value;
const form = el<HTMLFormElement>("registration");
const message = el<HTMLElement>("message");
const initialEmail = new URLSearchParams(location.hash.slice(1)).get("email");
if (initialEmail) {
  el<HTMLInputElement>("email").value = initialEmail;
  history.replaceState(null,"",location.pathname);
}
async function post(path: string, body: unknown) {
  const response = await fetch("/api/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store"
  });
  const result = await response.json() as { sent?: boolean; admin?: boolean; token?: string; pending?: boolean; activated?: boolean; error?: string };
  if (!response.ok) {
    const errors: Record<string, string> = {
      expired: "Link scaduto o già utilizzato. Se hai confermato, accedi con la tua password.",
      registration_closed: "Usa l’indirizzo email riservato al primo amministratore.",
      email_not_sent: "Invio non riuscito. Riprova tra poco.",
      username_taken: "Questo account esiste già. Accedi al pannello o recupera la password.",
      email_code_expired: "Codice scaduto. Richiedine un altro.",
      wrong_email_code: "Codice errato.",
      too_many_attempts: "Troppi tentativi. Attendi prima di riprovare.",
      registration_unavailable: "Account non disponibile. Torna al pannello."
    };
    throw Error(errors[result.error || ""] || "Operazione non riuscita. Riprova.");
  }
  return result;
}

const token = new URLSearchParams(location.hash.slice(1)).get("confirm");
el<HTMLInputElement>("show").onchange = () => {
  el<HTMLInputElement>("password").type = el<HTMLInputElement>("show").checked ? "text" : "password";
};
if (token) {
  form.hidden = true;
  el<HTMLElement>("intro").hidden = true;
  document.querySelector("h1")!.textContent = "Conferma registrazione";
  message.textContent = "Conferma in corso…";
  post("auth/enroll",{token}).then(result=>{
    history.replaceState(null,"",location.pathname);
    message.textContent=result.pending?"Registrazione completata. Attendi l’approvazione.":"Registrazione completata. Accedi con la password scelta.";
    const link=el<HTMLAnchorElement>("open");
    if(!result.admin){link.href="/hq?app=1";link.textContent="Accedi al diario";}
    link.hidden=!!result.pending;
  }).catch(error=>{message.textContent=error.message;});
}
form.onsubmit = async event => {
  event.preventDefault();
  const email=input("email").trim().toLowerCase(),password=input("password");
  const button = el<HTMLButtonElement>("create-button");
  button.disabled = true;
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
    const keys = await deriveAccountKeys(storage, email, password, salt);
    const recoveryKey = generateRecoveryKey();
    const recovery = await deriveRecoveryKeys(recoveryKey);
    const keyBundle = await createKeyBundle(storage, generateDataKey(), keys.encKey, recovery.encKey);
    await post("auth/enroll",{username:email,salt,authKey:keys.authKey,recoveryAuthKey:recovery.authKey,keyBundle,recovery:recoveryKey});
    form.reset();
    form.hidden=true;
    el<HTMLElement>("intro").hidden=true;
    message.textContent="Apri l’email inviata a "+email+" e premi Conferma registrazione entro 30 minuti. Conserva la chiave contenuta nel messaggio.";
  } catch(error) {
    message.textContent=error instanceof Error?error.message:"Invio non riuscito.";
  } finally {button.disabled=false;}
};
