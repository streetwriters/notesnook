/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string
  ) {
    super(message || code);
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

/** Prefer the configured public origin when generating links sent by email. */
export function publicOrigin(configured: string | undefined, fallback: string) {
  if (!configured) return fallback;
  const url = new URL(configured);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("PUBLIC_ORIGIN must be an HTTPS origin");
  return url.origin;
}

export function binary(body: ReadableStream, size: number): Response {
  return new Response(body, {
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "application/octet-stream",
      "Content-Length": String(size)
    }
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError)
    return json({ error: err.code, message: err.message }, err.status);
  console.error(err);
  return json({ error: "internal", message: "Internal error" }, 500);
}

export async function readJson<T = Record<string, unknown>>(
  request: Request,
  maxBytes: number
): Promise<T> {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > maxBytes) throw new HttpError(413, "too_large");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "too_large");
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object") throw new Error();
    return value as T;
  } catch {
    throw new HttpError(400, "bad_json");
  }
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const s = atob(value);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBase64(length: number): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(length)));
}

export async function sha256(...parts: (string | Uint8Array)[]) {
  const enc = new TextEncoder();
  const chunks = parts.map((p) => (typeof p === "string" ? enc.encode(p) : p));
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.length;
  }
  return toBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)));
}

export async function hmac(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    fromBase64(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );
  return toBase64(new Uint8Array(sig));
}

/** Compares two strings without leaking where they differ. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

export function requireBase64(
  value: unknown,
  field: string,
  minBytes: number,
  maxBytes: number
): string {
  if (typeof value !== "string" || !BASE64_RE.test(value))
    throw new HttpError(400, "invalid_" + field);
  const bytes = Math.floor((value.length * 3) / 4) - (value.match(/=/g) || []).length;
  if (bytes < minBytes || bytes > maxBytes)
    throw new HttpError(400, "invalid_" + field);
  return value;
}

export function requireString(
  value: unknown,
  field: string,
  maxLength: number
): string {
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength)
    throw new HttpError(400, "invalid_" + field);
  return value;
}

/** Accounts made before e-mail addresses were required. */
export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
/** New accounts are an e-mail address. */
export const EMAIL_RE =
  /^[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/;
export const ITEM_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export function normalizeUsername(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "invalid_username");
  const username = value.trim().toLowerCase();
  if (
    username.length > 254 ||
    !(USERNAME_RE.test(username) || EMAIL_RE.test(username))
  )
    throw new HttpError(400, "invalid_username");
  return username;
}

export function normalizeEmail(value: unknown): string {
  const email = normalizeUsername(value);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "invalid_email");
  return email;
}

export const now = () => Date.now();
