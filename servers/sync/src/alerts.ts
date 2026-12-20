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

// Optional e-mail alert on every sign-in and every unlock of the app.
// Off unless the Cloudflare project sets ALERT_EMAIL_TO and RESEND_API_KEY.
// The alert never holds journal content: only who, from which IP and when.

import { D1Database, Env } from "./types";
import { HttpError, json, now } from "./util";

export type AlertEvent = "unlock" | "login" | "recovery" | "register";

const EVENT_LABEL: Record<AlertEvent, string> = {
  unlock: "App sbloccata con la passphrase",
  login: "Accesso alla sincronizzazione online",
  recovery: "Accesso con la chiave di recupero",
  register: "Nuovo account di sincronizzazione creato"
};

// Caps that stop anyone from flooding the inbox through the public endpoint.
const PER_IP = { max: 10, window: 60 * 60 * 1000 };
const GLOBAL = { max: 60, window: 60 * 60 * 1000 };

export type WaitUntil = (promise: Promise<unknown>) => void;

export function alertsEnabled(env: Env) {
  return !!(env.ALERT_EMAIL_TO && env.RESEND_API_KEY);
}

/** Queues an alert e-mail without slowing down the response. */
export async function queueAlert(
  env: Env,
  request: Request,
  waitUntil: WaitUntil | undefined,
  event: AlertEvent,
  username?: string
) {
  if (!alertsEnabled(env)) return;
  const task = sendAlert(env, request, event, username).catch((e) =>
    console.error("alert e-mail failed", e)
  );
  if (waitUntil) waitUntil(task);
  else await task;
}

// POST /api/alerts/unlock  (no body) — sent by the app after each unlock.
export async function unlock(
  db: D1Database,
  env: Env,
  request: Request,
  waitUntil?: WaitUntil
) {
  if (!alertsEnabled(env)) return json({ ok: true, sent: false });
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const t = now();
  const count = async (key: string, window: number) =>
    (
      await db
        .prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?`)
        .bind(key, t - window)
        .first<{ n: number }>()
    )?.n || 0;
  if (
    (await count("alert:" + ip, PER_IP.window)) >= PER_IP.max ||
    (await count("alert:*", GLOBAL.window)) >= GLOBAL.max
  )
    throw new HttpError(429, "too_many_alerts");
  await db.batch([
    db.prepare(`DELETE FROM attempts WHERE at < ?`).bind(t - 60 * 60 * 1000),
    db
      .prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`)
      .bind("alert:" + ip, t),
    db
      .prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`)
      .bind("alert:*", t)
  ]);
  await queueAlert(env, request, waitUntil, "unlock");
  return json({ ok: true, sent: true }, 202);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Describes the browser from its User-Agent, e.g. "Chrome su Android". */
export function describeDevice(ua: string) {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
    ? "Opera"
    : /Firefox\//.test(ua)
    ? "Firefox"
    : /Chrome\//.test(ua)
    ? "Chrome"
    : /Safari\//.test(ua)
    ? "Safari"
    : "Browser sconosciuto";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
    ? "iPhone/iPad"
    : /Windows/.test(ua)
    ? "Windows"
    : /Mac OS X|Macintosh/.test(ua)
    ? "Mac"
    : /Linux/.test(ua)
    ? "Linux"
    : "sistema sconosciuto";
  return `${browser} su ${os}`;
}

export function buildAlert(
  request: Request,
  event: AlertEvent,
  username: string | undefined,
  timeZone: string,
  date = new Date()
) {
  const ip = request.headers.get("CF-Connecting-IP") || "sconosciuto";
  const ua = (request.headers.get("User-Agent") || "").slice(0, 300);
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf || {};
  const place = [cf.city, cf.region, cf.country]
    .filter((v) => typeof v === "string" && v)
    .join(", ");
  const when = new Intl.DateTimeFormat("it-IT", {
    dateStyle: "full",
    timeStyle: "medium",
    timeZone
  }).format(date);
  const who = username
    ? `utente "${username}" (${describeDevice(ua)})`
    : describeDevice(ua);
  const site = new URL(request.url).host;

  const rows: [string, string][] = [
    ["Evento", EVENT_LABEL[event]],
    ["Chi", who],
    ["IP", ip],
    ...(place ? [["Luogo (stimato)", place] as [string, string]] : []),
    ["Ora", `${when} (${timeZone})`],
    ["Sito", site],
    ["Browser", ua || "sconosciuto"]
  ];
  const subject = `Appojournal: ${EVENT_LABEL[event].toLowerCase()} da ${ip}`;
  const text =
    rows.map(([k, v]) => `${k}: ${v}`).join("\n") +
    "\n\nSe non sei stato tu, cambia subito la passphrase e la password.";
  const html =
    `<table cellpadding="4">` +
    rows
      .map(
        ([k, v]) =>
          `<tr><td><b>${escapeHtml(k)}</b></td><td>${escapeHtml(v)}</td></tr>`
      )
      .join("") +
    `</table><p>Se non sei stato tu, cambia subito la passphrase e la password.</p>`;
  return { subject, text, html };
}

async function sendAlert(
  env: Env,
  request: Request,
  event: AlertEvent,
  username?: string
) {
  const { subject, text, html } = buildAlert(
    request,
    event,
    username,
    env.ALERT_TIMEZONE || "Europe/Rome"
  );
  const res = await fetch(
    env.RESEND_API_URL || "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.ALERT_EMAIL_FROM || "Appojournal <onboarding@resend.dev>",
        to: env.ALERT_EMAIL_TO!.split(",").map((s) => s.trim()),
        subject,
        text,
        html
      })
    }
  );
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
