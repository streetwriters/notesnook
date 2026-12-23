// Integration tests for the sync server. Start it first with
//   npm run dev   (in servers/sync)
// then run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const BASE = process.env.SYNC_URL || "http://127.0.0.1:8788";
const b64 = (n) => randomBytes(n).toString("base64");

async function call(method, path, { token, body, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: raw ?? (body ? JSON.stringify(body) : undefined)
  });
  const type = res.headers.get("content-type") || "";
  const data = type.includes("json")
    ? await res.json()
    : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

const username = "test" + randomBytes(4).toString("hex") + "@example.com";
const salt = b64(16);
const authKey = b64(32);
const recoveryAuthKey = b64(32);
let token;

test("health", async () => {
  const r = await call("GET", "/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.data.sync, true);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("params for unknown user give a stable fake salt", async () => {
  const a = await call("GET", `/api/auth/params?username=${username}`);
  const b = await call("GET", `/api/auth/params?username=${username}`);
  assert.equal(a.status, 200);
  assert.equal(a.data.salt, b.data.salt);
  assert.equal(a.data.kdf.alg, "argon2id");
});

test("register", async () => {
  const bad = await call("POST", "/api/auth/register", {
    body: { username: "A!", salt, authKey, keyBundle: "x" }
  });
  assert.equal(bad.status, 400);
  const r = await call("POST", "/api/auth/register", {
    body: { username, salt, authKey, recoveryAuthKey, keyBundle: "bundle-1" }
  });
  assert.equal(r.status, 201);
  assert.ok(r.data.token);
  token = r.data.token;
  const dup = await call("POST", "/api/auth/register", {
    body: { username, salt, authKey, keyBundle: "bundle-1" }
  });
  assert.equal(dup.status, 409);
  const p = await call("GET", `/api/auth/params?username=${username}`);
  assert.equal(p.data.salt, salt);
});

test("login", async () => {
  const wrong = await call("POST", "/api/auth/login", {
    body: { username, authKey: b64(32) }
  });
  assert.equal(wrong.status, 401);
  const r = await call("POST", "/api/auth/login", {
    body: { username, authKey }
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.keyBundle, "bundle-1");
  const acc = await call("GET", "/api/account", { token: r.data.token });
  assert.equal(acc.data.username, username);
  const out = await call("POST", "/api/auth/logout", { token: r.data.token });
  assert.equal(out.status, 200);
  const after = await call("GET", "/api/account", { token: r.data.token });
  assert.equal(after.status, 401);
});

test("requests without a token are refused", async () => {
  assert.equal((await call("GET", "/api/sync/pull")).status, 401);
  assert.equal(
    (await call("GET", "/api/account", { token: b64(32) })).status,
    401
  );
});

test("push and pull", async () => {
  const p1 = await call("POST", "/api/sync/push", {
    token,
    body: {
      items: [
        { id: "a", data: "cipher-a" },
        { id: "b", data: "cipher-b" }
      ]
    }
  });
  assert.equal(p1.status, 200);
  assert.equal(p1.data.seq, 2);
  const all = await call("GET", "/api/sync/pull?since=0", { token });
  assert.deepEqual(
    all.data.items.map((i) => i.id),
    ["a", "b"]
  );
  assert.equal(all.data.more, false);

  // update a, delete b
  await call("POST", "/api/sync/push", {
    token,
    body: {
      items: [
        { id: "a", data: "cipher-a2" },
        { id: "b", data: null }
      ]
    }
  });
  const since = await call("GET", "/api/sync/pull?since=2", { token });
  assert.deepEqual(since.data.items, [
    { id: "a", seq: 3, data: "cipher-a2" },
    { id: "b", seq: 4, data: null }
  ]);
  assert.equal(since.data.seq, 4);

  const paged = await call("GET", "/api/sync/pull?since=0&limit=1", { token });
  assert.equal(paged.data.items.length, 1);
  assert.equal(paged.data.more, true);

  const acc = await call("GET", "/api/account", { token });
  assert.equal(acc.data.usage.bytes, "cipher-a2".length);
});

test("push validation", async () => {
  const bad = await call("POST", "/api/sync/push", {
    token,
    body: { items: [{ id: "../x", data: "y" }] }
  });
  assert.equal(bad.status, 400);
  const many = await call("POST", "/api/sync/push", {
    token,
    body: {
      items: Array.from({ length: 101 }, (_, i) => ({ id: "i" + i, data: "x" }))
    }
  });
  assert.equal(many.status, 413);
});

test("files", async () => {
  const blob = randomBytes(1000);
  const up = await call("PUT", "/api/files/file1", { token, raw: blob });
  assert.equal(up.status, 200);
  const down = await call("GET", "/api/files/file1", { token });
  assert.equal(down.status, 200);
  assert.deepEqual(Buffer.from(down.data), blob);
  const del = await call("DELETE", "/api/files/file1", { token });
  assert.equal(del.status, 200);
  assert.equal((await call("GET", "/api/files/file1", { token })).status, 404);
});

test("change password keeps data and ends other sessions", async () => {
  const other = (
    await call("POST", "/api/auth/login", { body: { username, authKey } })
  ).data.token;
  const newAuthKey = b64(32);
  const wrong = await call("PUT", "/api/account/password", {
    token,
    body: {
      authKey: b64(32),
      newSalt: b64(16),
      newAuthKey,
      newKeyBundle: "bundle-2"
    }
  });
  assert.equal(wrong.status, 403);
  const r = await call("PUT", "/api/account/password", {
    token,
    body: { authKey, newSalt: b64(16), newAuthKey, newKeyBundle: "bundle-2" }
  });
  assert.equal(r.status, 200);
  assert.equal(
    (await call("GET", "/api/account", { token: other })).status,
    401
  );
  const login = await call("POST", "/api/auth/login", {
    body: { username, authKey: newAuthKey }
  });
  assert.equal(login.data.keyBundle, "bundle-2");
  const pulled = await call("GET", "/api/sync/pull", { token });
  assert.equal(pulled.data.items.length, 2);

  const del = await call("DELETE", "/api/account", {
    token,
    body: { authKey: newAuthKey }
  });
  assert.equal(del.status, 200);
  assert.equal((await call("GET", "/api/account", { token })).status, 401);
});

test("recovery key signs in and resets the password", async () => {
  const name = "rec" + randomBytes(4).toString("hex") + "@example.com";
  const pw = b64(32);
  const rk = b64(32);
  await call("POST", "/api/auth/register", {
    body: {
      username: name,
      salt,
      authKey: pw,
      recoveryAuthKey: rk,
      keyBundle: "kb-1"
    }
  });
  const wrong = await call("POST", "/api/auth/recover", {
    body: { username: name, recoveryAuthKey: b64(32) }
  });
  assert.equal(wrong.status, 401);
  const r = await call("POST", "/api/auth/recover", {
    body: { username: name, recoveryAuthKey: rk }
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.keyBundle, "kb-1");
  const acc = await call("GET", "/api/account", { token: r.data.token });
  assert.equal(acc.data.hasRecoveryKey, true);
  const newPw = b64(32);
  const ch = await call("PUT", "/api/account/password", {
    token: r.data.token,
    body: {
      recoveryAuthKey: rk,
      newSalt: b64(16),
      newAuthKey: newPw,
      newKeyBundle: "kb-2"
    }
  });
  assert.equal(ch.status, 200);
  assert.equal(
    (
      await call("POST", "/api/auth/login", {
        body: { username: name, authKey: pw }
      })
    ).status,
    401
  );
  assert.equal(
    (
      await call("POST", "/api/auth/login", {
        body: { username: name, authKey: newPw }
      })
    ).status,
    200
  );
  // the old recovery key still works when no new one was set
  assert.equal(
    (
      await call("POST", "/api/auth/recover", {
        body: { username: name, recoveryAuthKey: rk }
      })
    ).status,
    200
  );
});

test("failed logins are rate limited", async () => {
  const name = "rl" + randomBytes(4).toString("hex") + "@example.com";
  let last;
  for (let i = 0; i < 11; i++)
    last = await call("POST", "/api/auth/login", {
      body: { username: name, authKey: b64(32) }
    });
  assert.equal(last.status, 429);
});

test("several journals (spaces) per account", async () => {
  const name = "sp" + randomBytes(4).toString("hex") + "@example.com";
  const pw = b64(32);
  const t = (
    await call("POST", "/api/auth/register", {
      body: { username: name, salt, authKey: pw, keyBundle: "kb" }
    })
  ).data.token;
  // items in the main journal and in a second one are kept apart
  await call("POST", "/api/sync/push", {
    token: t,
    body: { items: [{ id: "m1", data: "main-1" }] }
  });
  await call("POST", "/api/sync/push?space=j2", {
    token: t,
    body: { items: [{ id: "x1", data: "j2-1" }] }
  });
  const main = await call("GET", "/api/sync/pull?since=0", { token: t });
  assert.deepEqual(
    main.data.items.map((i) => i.id),
    ["m1"]
  );
  const j2 = await call("GET", "/api/sync/pull?since=0&space=j2", { token: t });
  assert.deepEqual(
    j2.data.items.map((i) => i.id),
    ["x1"]
  );
  assert.equal(
    (await call("GET", "/api/sync/pull?space=../x", { token: t })).status,
    400
  );

  // journal details are opaque blobs
  assert.equal(
    (
      await call("PUT", "/api/spaces/main", {
        token: t,
        body: { meta: "enc-main" }
      })
    ).status,
    200
  );
  assert.equal(
    (
      await call("PUT", "/api/spaces/j2", {
        token: t,
        body: { meta: "enc-j2" }
      })
    ).status,
    200
  );
  await call("PUT", "/api/spaces/j2", {
    token: t,
    body: { meta: "enc-j2-renamed" }
  });
  const list = await call("GET", "/api/spaces", { token: t });
  assert.deepEqual(
    list.data.spaces.map((s) => [s.id, s.meta]),
    [
      ["main", "enc-main"],
      ["j2", "enc-j2-renamed"]
    ]
  );
  // each journal says what the server holds for it
  for (const s of list.data.spaces) {
    assert.ok(s.items >= 1, `items in ${s.id}`);
    assert.ok(s.bytes > 0, `bytes in ${s.id}`);
    assert.ok(Math.abs(Date.now() - s.updatedAt) < 60_000, `time ${s.id}`);
  }

  // deleting a journal needs the password and removes its items only
  assert.equal(
    (
      await call("DELETE", "/api/spaces/j2", {
        token: t,
        body: { authKey: b64(32) }
      })
    ).status,
    403
  );
  assert.equal(
    (
      await call("DELETE", "/api/spaces/j2", {
        token: t,
        body: { authKey: pw }
      })
    ).status,
    200
  );
  assert.equal(
    (await call("GET", "/api/sync/pull?since=0&space=j2", { token: t })).data
      .items.length,
    0
  );
  assert.equal(
    (await call("GET", "/api/sync/pull?since=0", { token: t })).data.items
      .length,
    1
  );
  assert.deepEqual(
    (await call("GET", "/api/spaces", { token: t })).data.spaces.map(
      (s) => s.id
    ),
    ["main"]
  );
  const acc = await call("GET", "/api/account", { token: t });
  assert.equal(acc.data.usage.bytes, "main-1".length);
});

test("sharing a journal with another account", async () => {
  const hex = randomBytes(4).toString("hex");
  const register = async (name) =>
    (
      await call("POST", "/api/auth/register", {
        body: { username: name, salt, authKey: b64(32), keyBundle: "kb" }
      })
    ).data.token;
  const ownerName = `owner${hex}@example.com`;
  const memberName = `member${hex}@example.com`;
  const owner = await register(ownerName);
  const member = await register(memberName);
  // usernames without @ are no longer accepted for new accounts
  assert.equal(
    (
      await call("POST", "/api/auth/register", {
        body: {
          username: "plain" + hex,
          salt,
          authKey: b64(32),
          keyBundle: "kb"
        }
      })
    ).status,
    400
  );

  // key pairs: set once, then readable by others
  for (const t of [owner, member])
    assert.equal(
      (
        await call("PUT", "/api/account/keys", {
          token: t,
          body: { publicKey: b64(65), privateKeyBox: "box" }
        })
      ).status,
      200
    );
  assert.equal(
    (
      await call("PUT", "/api/account/keys", {
        token: member,
        body: { publicKey: b64(65), privateKeyBox: "box2" }
      })
    ).status,
    409
  );
  const key = await call(
    "GET",
    `/api/users/key?email=${encodeURIComponent(memberName)}`,
    { token: owner }
  );
  assert.equal(key.data.username, memberName);
  assert.ok(key.data.publicKey);
  const acc = await call("GET", "/api/account", { token: member });
  assert.equal(acc.data.privateKeyBox, "box");

  // the owner's journal, with one item
  await call("PUT", "/api/spaces/sh", { token: owner, body: { meta: "m" } });
  await call("POST", "/api/sync/push?space=sh", {
    token: owner,
    body: { items: [{ id: "o1", data: "from-owner" }] }
  });
  const q = `space=sh&owner=${encodeURIComponent(ownerName)}`;

  // not shared yet
  assert.equal(
    (await call("GET", `/api/sync/pull?since=0&${q}`, { token: member }))
      .status,
    403
  );
  // invite (read only): pending until accepted
  assert.equal(
    (
      await call("POST", "/api/spaces/sh/shares", {
        token: owner,
        body: { email: memberName, role: "read", keyBox: "sealed" }
      })
    ).status,
    200
  );
  const invites = await call("GET", "/api/shares", { token: member });
  assert.deepEqual(
    invites.data.shares.map((s) => [
      s.owner,
      s.space,
      s.role,
      s.status,
      s.keyBox
    ]),
    [[ownerName, "sh", "read", "pending", "sealed"]]
  );
  assert.equal(
    (await call("GET", `/api/sync/pull?since=0&${q}`, { token: member }))
      .status,
    403
  );
  await call("POST", "/api/shares/accept", {
    token: member,
    body: { owner: ownerName, space: "sh" }
  });
  const pulled = await call("GET", `/api/sync/pull?since=0&${q}`, {
    token: member
  });
  assert.deepEqual(
    pulled.data.items.map((i) => i.data),
    ["from-owner"]
  );
  // read only: cannot write
  assert.equal(
    (
      await call("POST", `/api/sync/push?${q}`, {
        token: member,
        body: { items: [{ id: "m1", data: "from-member" }] }
      })
    ).status,
    403
  );
  // write access: the item lands in the owner's journal
  await call("POST", "/api/spaces/sh/shares", {
    token: owner,
    body: { email: memberName, role: "write", keyBox: "sealed2" }
  });
  assert.equal(
    (
      await call("POST", `/api/sync/push?${q}`, {
        token: member,
        body: { items: [{ id: "m1", data: "from-member" }] }
      })
    ).status,
    200
  );
  const ownerView = await call("GET", "/api/sync/pull?since=0&space=sh", {
    token: owner
  });
  assert.deepEqual(ownerView.data.items.map((i) => i.data).sort(), [
    "from-member",
    "from-owner"
  ]);
  const list = await call("GET", "/api/spaces/sh/shares", { token: owner });
  assert.deepEqual(
    list.data.members.map((m) => [m.email, m.role, m.status]),
    [[memberName, "write", "accepted"]]
  );

  // a new key for the journal: old devices are told to fetch it
  const reset = await call("POST", "/api/spaces/sh/reset", {
    token: owner, body: { seq: ownerView.data.seq, epoch: 0 }
  });
  assert.equal(reset.data.epoch, 1);
  const stale = await call("GET", `/api/sync/pull?since=0&${q}&epoch=0`, {
    token: member
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.error, "journal_rekeyed");
  const fresh = await call("GET", `/api/sync/pull?since=0&${q}&epoch=1`, {
    token: member
  });
  assert.equal(fresh.data.items.length, 0);

  // removed: no more access
  await call(
    "DELETE",
    `/api/spaces/sh/shares?email=${encodeURIComponent(memberName)}`,
    { token: owner }
  );
  assert.equal(
    (await call("GET", `/api/sync/pull?since=0&${q}`, { token: member }))
      .status,
    403
  );
  assert.equal(
    (await call("GET", "/api/shares", { token: member })).data.shares.length,
    0
  );
});

test("changing the account name to an e-mail address", async () => {
  const hex = randomBytes(4).toString("hex");
  const first = `first${hex}@example.com`;
  const pw = b64(32);
  const t = (
    await call("POST", "/api/auth/register", {
      body: { username: first, salt, authKey: pw, keyBundle: "kb" }
    })
  ).data.token;
  const next = `next${hex}@example.com`;
  const newPw = b64(32);
  assert.equal(
    (
      await call("PUT", "/api/account/password", {
        token: t,
        body: {
          authKey: pw,
          newUsername: next,
          newSalt: b64(16),
          newAuthKey: newPw,
          newKeyBundle: "kb2"
        }
      })
    ).status,
    200
  );
  assert.equal(
    (await call("GET", "/api/account", { token: t })).data.username,
    next
  );
  assert.equal(
    (
      await call("POST", "/api/auth/login", {
        body: { username: next, authKey: newPw }
      })
    ).status,
    200
  );
});

// Needs the server started with ADMIN_EMAIL=admin@example.com and
// ADMIN_TEMP_PASSWORD=temporary-pass-1 (as `npm run dev` does).
test("admin: first access with the temporary password, then accounts list", async () => {
  const health = await call("GET", "/api/health");
  if (!health.data.admin) return; // server started without an admin
  const admin = "admin@example.com";
  const wrong = await call("POST", "/api/auth/first-access", {
    body: { email: admin, password: "not-it" }
  });
  assert.equal(wrong.status, 404);
  const other = await call("POST", "/api/auth/first-access", {
    body: { email: "someone@example.com", password: "temporary-pass-1" }
  });
  assert.equal(other.status, 404);
  const first = await call("POST", "/api/auth/first-access", {
    body: { email: admin, password: "temporary-pass-1" }
  });
  assert.equal(first.status, 200);
  const adminKey = b64(32);
  // The token only works for the admin's own e-mail.
  const stolen = await call("POST", "/api/auth/register", {
    body: { username: "thief@example.com", salt: b64(16), authKey: b64(32), keyBundle: "kb", setupToken: first.data.setupToken }
  });
  assert.equal(stolen.status, 403);
  const reg = await call("POST", "/api/auth/register", {
    body: { username: admin, salt: b64(16), authKey: adminKey, keyBundle: "kb", setupToken: first.data.setupToken }
  });
  assert.equal(reg.status, 201);
  const adminToken = reg.data.token;
  // Once the account exists, the temporary password no longer works.
  const again = await call("POST", "/api/auth/first-access", {
    body: { email: admin, password: "temporary-pass-1" }
  });
  assert.equal(again.status, 404);

  const me = await call("GET", "/api/account", { token: adminToken });
  assert.equal(me.data.isAdmin, true);
  const list = await call("GET", "/api/admin/users", { token: adminToken });
  assert.equal(list.status, 200);
  assert.ok(list.data.users.some((u) => u.email === admin && u.isAdmin));

  // Other accounts can't use the admin endpoints.
  const victim = "victim" + randomBytes(4).toString("hex") + "@example.com";
  const v = await call("POST", "/api/auth/register", {
    body: { username: victim, salt: b64(16), authKey: b64(32), keyBundle: "kb" }
  });
  assert.equal(v.status, 201);
  const notAdmin = await call("GET", "/api/admin/users", { token: v.data.token });
  assert.equal(notAdmin.status, 403);
  const del = await call("DELETE", `/api/admin/users?email=${encodeURIComponent(victim)}`, { token: adminToken });
  assert.equal(del.status, 200);
  const gone = await call("GET", "/api/account", { token: v.data.token });
  assert.equal(gone.status, 401);

  // Clean up, so the test can run again.
  const bye = await call("DELETE", "/api/account", { token: adminToken, body: { authKey: adminKey } });
  assert.equal(bye.status, 200);
});
