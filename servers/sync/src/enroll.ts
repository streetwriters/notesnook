import {checkLimit,ipKey,recordAttempt,register,logout} from "./auth";
import {Env,D1Database} from "./types";
import {fromBase64,toBase64,json,HttpError,normalizeEmail,randomBase64,readJson,sha256,requireBase64,requireString,publicOrigin} from "./util";
import {verificationEnabled} from "./verify";

// Keep the pending credentials encrypted until the mailbox supplies the token.
async function linkKey(token:string) {
  return crypto.subtle.importKey("raw",fromBase64(token),"AES-GCM",false,["encrypt","decrypt"]);
}
export async function enroll(db:D1Database,secret:string,env:Env,request:Request) {
  if(!verificationEnabled(env)||!env.PUBLIC_ORIGIN||env.FIRST_USER_ADMIN!=="true")
    throw new HttpError(503,"mail_disabled");
  const b=await readJson(request,16384);
  const now=Date.now();
  await db.prepare("DELETE FROM meta WHERE key LIKE 'enroll:%' AND json_extract(value,'$.expires')<=?").bind(now).run();
  if(b.token!==undefined){
    const key="enroll:"+await sha256(requireString(b.token,"token",128));
    const row=await db.prepare("SELECT value FROM meta WHERE key=?").bind(key).first<{value:string}>();
    if(!row)throw new HttpError(403,"expired");
    const {cipher,iv,expires}=JSON.parse(row.value);
    if(expires<=now)throw new HttpError(403,"expired");
    const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromBase64(iv)},await linkKey(String(b.token)),fromBase64(cipher));
    const payload=JSON.parse(new TextDecoder().decode(clear));
    const response=await register(db,secret,env,new Request(request.url,{method:"POST",headers:request.headers,body:JSON.stringify(payload)}),undefined,true);
    await db.prepare("DELETE FROM meta WHERE key=?").bind(key).run();
    const result=await response.json() as {token?:string;pending?:boolean};
    if(result.token)await logout(db,new Request(request.url,{headers:{Authorization:"Bearer "+result.token}}));
    return json({pending:!!result.pending,admin:!env.ADMIN_EMAIL});
  }
  const username=normalizeEmail(b.username);
  if(!env.ADMIN_EMAIL && env.ACTIVATION_TO && username!==env.ACTIVATION_TO)throw new HttpError(403,"registration_closed");
  const limit="enroll-ip:"+await ipKey(request,secret),target="enroll-mail:"+await sha256(username);
  for(const key of [limit,target])await checkLimit(db,key,{max:5,window:3600000});
  if(await db.prepare("SELECT id FROM users WHERE username=?").bind(username).first())throw new HttpError(409,"username_taken");
  const recovery=requireString(b.recovery,"recovery",80);
  if(!/^[a-f0-9]{8}(-[a-f0-9]{8}){7}$/.test(recovery))throw new HttpError(400,"invalid_key");
  const payload={username,salt:requireBase64(b.salt,"salt",16,32),authKey:requireBase64(b.authKey,"authKey",32,64),recoveryAuthKey:requireBase64(b.recoveryAuthKey,"recoveryAuthKey",32,64),keyBundle:requireString(b.keyBundle,"keyBundle",8192)};
  const token=randomBase64(32),key="enroll:"+await sha256(token);
  const link=publicOrigin(env.PUBLIC_ORIGIN,"")+"/hq-first-access#"+new URLSearchParams({confirm:token});
  const iv=randomBase64(12);
  const cipher=toBase64(new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:fromBase64(iv)},await linkKey(token),new TextEncoder().encode(JSON.stringify(payload)))));
  await recordAttempt(db,limit,target);
  await db.prepare("INSERT INTO meta(key,value) VALUES(?,?)").bind(key,JSON.stringify({cipher,iv,expires:now+1800000})).run();
  const response=await fetch(env.RESEND_API_URL||"https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:env.MAIL_FROM,to:[username],subject:"Appojournal · Conferma registrazione e chiave di recupero",text:"Conferma solo se hai scelto tu la password. In caso contrario ignora questa email. Il link scade tra 30 minuti.\n\n"+link+"\n\nChiave di recupero personale da conservare al sicuro\n"+recovery,html:'<p>Conferma solo se hai scelto tu la password. Altrimenti ignora questa email.</p><p><a href="'+link+'">Conferma registrazione</a> (entro 30 minuti)</p><p>Conserva al sicuro questa chiave di recupero personale.</p><code>'+recovery+'</code>'})});
  if(!response.ok){await db.prepare("DELETE FROM meta WHERE key=?").bind(key).run();throw new HttpError(502,"email_not_sent");}
  return json({sent:true});
}
