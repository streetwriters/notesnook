import {
  deriveAccountKeys,
  openKeyBundle,
  type AppoSyncState
} from "@notesnook/core";
import { NNStorage } from "../interfaces/storage";

async function request(path: string, body?: unknown) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "Email o password errata."
        : data.message || "Accesso online non disponibile."
    );
  return data;
}

/** Verify the online account before the device's encrypted database is opened. */
export async function authenticateOnlineAccess(
  email: string,
  password: string
): Promise<AppoSyncState> {
  const username = email.trim().toLowerCase();
  if (!username.includes("@") || !password)
    throw Error("Inserisci email e password.");
  const storage = new NNStorage("appo-login-preview", () => null, "memory");
  const { salt } = await request(
    "auth/params?username=" + encodeURIComponent(username)
  );
  const keys = await deriveAccountKeys(storage, username, password, salt);
  const { token, keyBundle } = await request("auth/login", {
    username,
    authKey: keys.authKey
  });
  try {
    const { dataKey } = await openKeyBundle(
      storage,
      keyBundle,
      keys.encKey,
      "password"
    );
    return { username, token, dataKey, seq: 0, pushAll: true };
  } catch (error) {
    void discardOnlineAccess(token);
    throw error;
  }
}

export async function discardOnlineAccess(token: string) {
  if (!token) return;
  await fetch("/api/auth/logout", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: "{}",
    keepalive: true
  }).catch(() => undefined);
}
