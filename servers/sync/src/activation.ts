import { D1Database, Env } from "./types";
import { HttpError, json, normalizeEmail, randomBase64, readJson, requireBase64, requireString, sha256 } from "./util";
import { checkCode, verificationEnabled } from "./verify";
import { isAdmin } from "./admin";

// Only enable this for an explicitly selected, unused administrator account.
const empty = `seq=0 AND bytes=0 AND public_key IS NULL AND private_key_box IS NULL
 AND NOT EXISTS(SELECT 1 FROM items WHERE user_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM spaces WHERE user_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM files WHERE user_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM shares WHERE owner_id=users.id OR member_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM public_notes WHERE owner_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM public_journals WHERE owner_id=users.id)
 AND NOT EXISTS(SELECT 1 FROM meta WHERE key='admin_activated')`;

export async function activationTarget(db:D1Database, env:Env, email:string) {
  if (!env.ACTIVATION_FROM || !isAdmin(env,env.ACTIVATION_FROM) || email!==env.ACTIVATION_TO) return null;
  return db.prepare(`SELECT id FROM users WHERE username=? AND access_state='active' AND ${empty}
    AND NOT EXISTS(SELECT 1 FROM users WHERE username=?)`).bind(env.ACTIVATION_FROM,email).first<{id:number}>();
}

export async function activate(db:D1Database, env:Env, request:Request, secret:string) {
  const b=await readJson(request,16384);
  const email=normalizeEmail(b.username);
  const target=await activationTarget(db,env,email);
  if (!target) throw new HttpError(403,"activation_unavailable");
  const salt=requireBase64(b.salt,"salt",16,32);
  const auth=requireBase64(b.authKey,"authKey",32,64);
  const recovery=requireBase64(b.recoveryAuthKey,"recoveryAuthKey",32,64);
  const bundle=requireString(b.keyBundle,"keyBundle",8192);
  const byCode = b.emailCode !== undefined;
  if (byCode) {
    if (!verificationEnabled(env)) throw new HttpError(503,"mail_disabled");
    await checkCode(db,secret,env,email,b.emailCode);
  }
  const digest=byCode ? "" : await sha256("activate:"+email+":"+requireString(b.resetToken,"resetToken",128));
  const ss=randomBase64(16), rs=randomBase64(16);
  const id=target.id;
  // D1 executes the batch atomically. Every follow-up write is bound to this
  // unique server salt, so an expired or replayed link cannot change state.
  const guard="EXISTS(SELECT 1 FROM users WHERE id=? AND server_salt=?)";
  const [updated]=await db.batch([
    db.prepare(`UPDATE users SET username=?,salt=?,server_salt=?,verifier=?,key_bundle=?,
      recovery_server_salt=?,recovery_verifier=? WHERE id=? AND username=? AND access_state='active'
      AND ${empty} AND (?=1 OR EXISTS(SELECT 1 FROM recovery_resets WHERE user_id=users.id AND token_hash=? AND expires_at>?))
      RETURNING id`).bind(email,salt,ss,await sha256(ss,":",auth),bundle,rs,await sha256(rs,":",recovery),id,env.ACTIVATION_FROM,byCode ? 1 : 0,digest,Date.now()),
    db.prepare(`INSERT OR REPLACE INTO meta(key,value) SELECT 'first_admin_email',? WHERE ${guard}`).bind(email,id,ss),
    db.prepare(`INSERT INTO meta(key,value) SELECT 'admin_activated','1' WHERE ${guard}`).bind(id,ss),
    db.prepare(`DELETE FROM recovery_resets WHERE user_id=? AND ${guard}`).bind(id,id,ss),
    db.prepare(`DELETE FROM sessions WHERE user_id=? AND ${guard}`).bind(id,id,ss),
    db.prepare(`DELETE FROM session WHERE userId='appo-u'||? AND ${guard}`).bind(id,id,ss),
    db.prepare(`DELETE FROM hq_panel WHERE uid=? AND ${guard}`).bind(id,id,ss)
  ]);
  if(!updated.results.length) throw new HttpError(403,"invalid_reset_link");
  return json({ok:true});
}
