import site from './dist/server/index.js';

const config = {
  apiKey: 'AIzaSyCRXrXxYlVMV3j1iKpUEdoJy6feaeyhenE',
  authDomain: 'bhoo-realty.firebaseapp.com',
  projectId: 'bhoo-realty',
  appId: '1:697177822310:web:3999be850bacc5e355c9a7',
};
const cookieName = '__Host-bhoo-preview';
const cookie = (token, age) => `${cookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const noStore = {'cache-control':'no-store'};
const redirect = (path, token='', age=0) => new Response(null, {
  status:303, headers:{...noStore,location:path,'set-cookie':cookie(token,age)}
});

async function verifyToken(token) {
  if (!token || token.length > 3500 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  let claims;
  try {
    const segment = token.split('.')[1].replaceAll('-','+').replaceAll('_','/');
    claims = JSON.parse(atob(segment));
  } catch { return null; }
  if (claims.aud !== config.projectId || claims.iss !== 'https://securetoken.google.com/'+config.projectId ||
      !Number.isInteger(claims.exp) || claims.exp <= Date.now()/1000) return null;
  const endpoint = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+config.apiKey;
  const response = await fetch(endpoint, {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({idToken:token}),
    signal:AbortSignal.timeout(7000)
  });
  if (!response.ok) return null;
  const user = (await response.json()).users?.[0];
  return user?.localId === claims.sub && !user.disabled && user.emailVerified && typeof user.email==='string'
    ? {uid:user.localId,email:user.email,maxAge:Math.floor(claims.exp-Date.now()/1000)} : null;
}

const authScript = `
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
const auth=initializeAuth(initializeApp(${JSON.stringify(config)}),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const form=document.querySelector('form'), status=document.querySelector('[role=status]');
async function action(run){
 document.querySelectorAll('button').forEach(b=>b.disabled=true);
 status.textContent='';
 try{await run();}
 catch(error){
  const messages={'auth/unauthorized-domain':'This preview hostname still needs to be added to Firebase Authorized domains.','auth/operation-not-allowed':'Enable this sign-in method in Firebase Authentication.','auth/invalid-credential':'Check your email and password.','auth/email-already-in-use':'An account already uses that email. Try signing in.'};
  status.textContent=messages[error.code]||error.message||'Sign-in failed. Try again.';
 }finally{document.querySelectorAll('button').forEach(b=>b.disabled=false);}
}
async function enter(user){
 if(!user.emailVerified){status.textContent='Verify your email before signing in.';return;}
 const response=await fetch('/preview-session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:await user.getIdToken()})});
 if(!response.ok)throw new Error('Unable to start your preview session. Try signing in again.');
 location.assign('/account');
}
form.addEventListener('submit',event=>{
 event.preventDefault();
 const {email,password}=form.elements;
 action(async()=>{
  if(event.submitter.value==='register'){
   if(password.value.length<8)throw new Error('Use at least eight characters for your password.');
   const {user}=await createUserWithEmailAndPassword(auth,email.value,password.value);
   await sendEmailVerification(user);
   status.textContent='Check your inbox to verify your email, then sign in.';
  }else await enter((await signInWithEmailAndPassword(auth,email.value,password.value)).user);
 });
});
document.querySelector('#google').onclick=()=>action(async()=>enter((await signInWithPopup(auth,new GoogleAuthProvider())).user));
document.querySelector('#reset').onclick=()=>action(async()=>{
 if(!form.elements.email.reportValidity())return;
 await sendPasswordResetEmail(auth,form.elements.email.value);
 status.textContent='If that email has an account, check your inbox for a reset link.';
});
`;

const authPage = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · BhooRealty preview</title><style>
body{font:1rem system-ui;background:#f7f3ec;color:#16291f;margin:0;padding:1.25rem} main{max-width:28rem;margin:3rem auto;background:white;padding:1.5rem;border:1px solid #d8dace;border-radius:14px} label{display:grid;gap:.3rem;margin:1rem 0} input,button{font:inherit;padding:.65rem;border:1px solid #819389;border-radius:6px} button{cursor:pointer;background:#f2d498;margin:.2rem .2rem .2rem 0} a{color:inherit} p:empty{display:none}
</style><main><a href="/">BhooRealty home</a><h1>Sign in or register</h1><p>Use your BhooRealty preview account.</p>
<form><label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" name="password" required autocomplete="current-password"></label>
<button name="mode" value="login">Sign in</button><button name="mode" value="register">Create account</button><button type="button" id="reset">Reset password</button></form>
<button type="button" id="google">Continue with Google</button><p role="status" aria-live="polite"></p></main><script type="module" src="/preview-auth.js"></script></html>`;

export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    const path=url.pathname;
    if(path==='/preview-auth.js') return new Response(authScript,{headers:{'content-type':'text/javascript; charset=utf-8','x-content-type-options':'nosniff',...noStore}});
    if(path==='/signout-with-chatgpt')return redirect('/');
    if(path==='/preview-session'){
      if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return new Response(null,{status:403});
      try{
        const {token}=await request.json();
        const user=await verifyToken(typeof token==='string'?token:'');
        if(!user)return new Response(null,{status:401});
        return new Response(null,{status:204,headers:{...noStore,'set-cookie':cookie(token,user.maxAge)}});
      }catch{return new Response(null,{status:401});}
    }
    const headers=new Headers(request.headers);
    // These headers are trusted on Sites only. On this Worker, derive them exclusively from Firebase.
    headers.delete('oai-authenticated-user-id');
    headers.delete('oai-authenticated-user-email');
    const token=headers.get('cookie')?.split(';').map(value=>value.trim()).find(value=>value.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    let user=null;
    if(token){
      try{user=await verifyToken(token);}catch{}
    }
    if(!user&&(path==='/account'||path==='/signin-with-chatgpt')){
      return new Response(authPage,{headers:{...noStore,'content-type':'text/html; charset=utf-8','referrer-policy':'no-referrer'}});
    }
    if(user){
      headers.set('oai-authenticated-user-id','firebase:'+user.uid);
      headers.set('oai-authenticated-user-email',user.email);
    }
    return site.fetch(new Request(request,{headers}),env);
  }
};
