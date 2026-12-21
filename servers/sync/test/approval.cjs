const {handleApi}=require(require('node:path').resolve(process.argv[2]))
const assert=require('node:assert/strict')
const sql=new (require('node:sqlite').DatabaseSync)(':memory:')
const DB={
 prepare(query){
  let args=[]
  return {bind(...values){args=values;return this},first:()=>sql.prepare(query).get(...args),
   all:()=>({results:sql.prepare(query).all(...args)}),async run(){return sql.prepare(query).run(...args)}}
 },
 async batch(items){for(const i of items)await i.run()}
}
const env={DB,ADMIN_EMAIL:'admin@example.org',ADMIN_TEMP_PASSWORD:'test-only-password'}
async function call(path,status,body,token,method=body?'POST':'GET'){
 const r=await handleApi(new Request('https://example.org/api/'+path,{method,
 headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)}),env)
 const data=await r.json()
 assert.equal(r.status,status,path+' '+JSON.stringify(data))
 return data
}
async function test(){
 const a={username:env.ADMIN_EMAIL,salt:Buffer.alloc(16).toString('base64'),authKey:Buffer.alloc(32).toString('base64'),keyBundle:'encrypted'}
 await call('auth/register',403,a)
 const setup=await call('auth/first-access',200,{email:a.username,password:env.ADMIN_TEMP_PASSWORD})
 const admin=(await call('auth/register',201,{...a,...setup})).token
 const u={...a,username:'Test@Example.org',recoveryAuthKey:a.authKey}
 assert.deepEqual(await call('auth/register',202,u),{pending:true})
 await call('auth/login',403,u)
 await call('auth/recover',403,u)
 const list=async()=> (await call('admin/users',200,undefined,admin)).users
 const user=(await list()).find(x=>x.email==='test@example.org')
 assert.equal(user.status,'pending')
 const set=(enabled,token=admin,status=200,id=user.id)=>call('admin/users',status,{id,enabled},token,'PUT')
 await set(false,admin,403,(await list()).find(x=>x.isAdmin).id)
 await set(true)
 const token=(await call('auth/login',200,u)).token
 await set(false,token,403)
 await call('account',200,undefined,token)
 await set(false)
 await call('account',401,undefined,token)
 await call('auth/login',403,u)
 await call('auth/recover',403,u)
 await set(true)
 await call('account',401,undefined,token)
 await call('auth/login',200,u)
 console.log('Approval flow OK')
}
test()
