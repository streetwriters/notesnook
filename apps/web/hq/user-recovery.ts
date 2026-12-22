import { Sodium } from "../../../packages/sodium/src/browser";
import Password from "../../../packages/crypto/src/password";
import Encryption from "../../../packages/crypto/src/encryption";
import Decryption from "../../../packages/crypto/src/decryption";
import { accountSalt } from "../src/interfaces/account-salt";
import {
  deriveAccountKeys,
  deriveRecoveryKeys,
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
element<HTMLInputElement>("email").value = fragment.get("email") || "";
if (location.hash) history.replaceState(null, "", "/hq?recupera=1");

element<HTMLButtonElement>("email-link").onclick = async () => {
  const email = element<HTMLInputElement>("email");
  if (!email.reportValidity()) return;
  const button = element<HTMLButtonElement>("email-link");
  button.disabled = true;
  try {
    await request("auth/recovery-email", "POST", { email: email.value.trim().toLowerCase() });
    message.textContent = "Se l’account è abilitato, riceverai un collegamento. Controlla anche lo spam.";
  } catch {
    message.textContent = "Invio non disponibile. Riprova più tardi.";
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
    if (response.status === 429) throw Error("Troppi tentativi. Riprova più tardi.");
    throw Error("Email o chiave di recupero non valida, oppure servizio non disponibile.");
  }
  return response.json();
}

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
