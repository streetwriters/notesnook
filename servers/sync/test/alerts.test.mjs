// Tests for the sign-in/unlock e-mail alerts. They need the server started
// with alerts pointed at a fake Resend that this file runs:
//   npm run dev:alerts   (in servers/sync)
// then: ALERTS=1 node --test test/alerts.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const BASE = process.env.SYNC_URL || "http://127.0.0.1:8788";
const MOCK_PORT = 8799;
const skip = !process.env.ALERTS && "set ALERTS=1 and run npm run dev:alerts";
const b64 = (n) => randomBytes(n).toString("base64");

let mails = [];
let server;
before(async () => {
  if (skip) return;
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      mails.push({ auth: req.headers.authorization, ...JSON.parse(body) });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"id":"test"}');
    });
  });
  await new Promise((r) => server.listen(MOCK_PORT, "127.0.0.1", r));
});
after(() => server?.close());

const waitForMail = async (n) => {
  for (let i = 0; i < 50 && mails.length < n; i++)
    await new Promise((r) => setTimeout(r, 100));
  return mails;
};

// Asks for a verification code for `email` and reads it from the fake Resend.
async function getCode(call, email) {
  const before = mails.length;
  const r = await call("/api/auth/email-code", { email });
  assert.equal(r.status, 200);
  const got = await waitForMail(before + 1);
  const mail = got.slice(before).find((m) => m.to?.[0] === email);
  assert.ok(mail, "code e-mail sent");
  return /(\d{6})/.exec(mail.subject)[1];
}

test("new accounts need the code sent to their e-mail", { skip }, async () => {
  const email = "verify" + randomBytes(4).toString("hex") + "@example.com";
  const ip = "198.51.100." + (Date.now() % 250);
  const call = (path, body) =>
    fetch(BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify(body)
    });
  const health = await (await fetch(BASE + "/api/health")).json();
  assert.equal(health.verifyEmail, true);
  const account = { username: email, salt: b64(16), authKey: b64(32), keyBundle: "kb" };
  const none = await call("/api/auth/register", account);
  assert.equal(none.status, 400);
  assert.equal((await none.json()).error, "email_code_required");
  mails = [];
  const code = await getCode(call, email);
  assert.equal(mails[0].from, "Appojournal <noreply@example.com>");
  const wrong = code === "000000" ? "111111" : "000000";
  const bad = await call("/api/auth/register", { ...account, emailCode: wrong });
  assert.equal((await bad.json()).error, "wrong_email_code");
  const ok = await call("/api/auth/register", { ...account, emailCode: code });
  assert.equal(ok.status, 201);
  // A code works once.
  const again = await call("/api/auth/register", {
    ...account, username: "other" + email, emailCode: code
  });
  assert.equal(again.status, 400);
});

test("health says alerts are on", { skip }, async () => {
  const r = await (await fetch(BASE + "/api/health")).json();
  assert.equal(r.alerts, true);
});

test("unlock sends an alert with IP, time and device, no journal data", { skip }, async () => {
  mails = [];
  const res = await fetch(BASE + "/api/alerts/unlock", {
    method: "POST",
    headers: {
      "CF-Connecting-IP": "203.0.113.7",
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
    }
  });
  assert.equal(res.status, 202);
  const [mail] = await waitForMail(1);
  assert.ok(mail, "no e-mail sent");
  assert.equal(mail.auth, "Bearer test-key");
  assert.deepEqual(mail.to, ["owner@example.com"]);
  assert.match(mail.subject, /sbloccata/);
  assert.match(mail.text, /IP: \S+/);
  assert.match(mail.text, /Chrome su Android/);
  assert.match(mail.text, /Europe\/Rome/);
});

test("login sends an alert naming the user", { skip }, async () => {
  const username = "alert" + randomBytes(4).toString("hex") + "@example.com";
  const authKey = b64(32);
  const ip = "192.0.2." + (Date.now() % 250);
  const call = (path, body) =>
    fetch(BASE + path, {
      method: "POST",
      // Own IP, so the sign-up rate limit of the other tests doesn't apply.
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify(body)
    });
  mails = [];
  const reg = await call("/api/auth/register", {
    username, salt: b64(16), authKey, keyBundle: "kb",
    emailCode: await getCode(call, username)
  });
  assert.equal(reg.status, 201);
  const login = await call("/api/auth/login", { username, authKey });
  assert.equal(login.status, 200);
  const got = await waitForMail(2);
  assert.ok(got.some((m) => /Nuovo account/.test(m.text) && m.text.includes(username)));
  assert.ok(got.some((m) => /Accesso alla sincronizzazione/.test(m.text) && m.text.includes(username)));
  // A failed login sends nothing.
  mails = [];
  const bad = await call("/api/auth/login", { username, authKey: b64(32) });
  assert.equal(bad.status, 401);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(mails.filter((m) => m.text.includes(username)).length, 0);
});

test("unlock alerts are rate limited per IP", { skip }, async () => {
  const headers = { "CF-Connecting-IP": "198.51.100." + (Date.now() % 200) };
  const statuses = [];
  for (let i = 0; i < 12; i++)
    statuses.push(
      (await fetch(BASE + "/api/alerts/unlock", { method: "POST", headers })).status
    );
  assert.ok(statuses.includes(429), statuses.join(","));
});
