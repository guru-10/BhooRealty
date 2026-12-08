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
const modes=[...document.querySelectorAll('[data-mode]')];
function setMode(register){
 const submit=form.querySelector('[type=submit]');
 submit.value=register?'register':'login';
 submit.textContent=register?'Create account':'Sign in';
 form.elements.password.autocomplete=register?'new-password':'current-password';
 form.elements.password.minLength=register?8:0;
 document.querySelector('#password-hint').hidden=!register;
 document.querySelector('#reset').hidden=register;
 for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===submit.value));
 status.textContent='';
}
for(const button of modes)button.onclick=()=>setMode(button.dataset.mode==='register');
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
  if((event.submitter??form.querySelector('[type=submit]')).value==='register'){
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

const authPage = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Account | BhooRealty</title><style>\n:root{color-scheme:light;font:16px system-ui,sans-serif;color:#1c2e24;background:#f6f3eb}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:clamp(.75rem,4vw,3rem)}.auth{background:#fffefa;border:1px solid #deddd2;border-radius:18px;overflow:hidden;width:min(100%,880px);display:grid;grid-template-columns: minmax(0,.9fr) minmax(0,1.1fr);box-shadow:0 20px 55px #19372916}.brand-panel{background:#173b2d;color:#fff8e9;display:flex;flex-direction:column;justify-content:space-between;gap:3rem;padding:clamp(1.4rem,5vw,3rem)}.brand{color:#f2cc73;text-decoration:none;font-weight:800;letter-spacing:.1em}.brand-panel p{font:clamp(1.5rem,3.7vw,2.6rem)/1.1 Georgia,serif;max-width:12ch;margin:0}.content{padding:clamp(1.25rem,5vw,3rem)}h1{font-size:clamp(1.6rem,4vw,2.3rem);margin:0 0 .9rem;letter-spacing:-.035em}.modes{display:flex;gap:.3rem;background:#edf0e9;border-radius:9px;padding:.25rem;margin-bottom:1.1rem}button,input{font:inherit}button{cursor:pointer}button:disabled{opacity:.65;cursor:wait}.modes button{flex:1;color:#1c2e24;border:0;background:transparent;padding:.55rem;border-radius:7px;font-weight:650}.modes button[aria-pressed=true]{background:#fff;box-shadow:0 1px 4px #10261b26}label{display:grid;gap:.35rem;font-weight:650;margin:.8rem 0}input{width:100%;min-height:45px;padding:.6rem .75rem;background:white;border:1px solid #9eab9e;border-radius:8px;color:inherit}.primary,.google{display:block;width:100%;border-radius:8px;padding:.65rem;font-weight:700;min-height:44px}.primary{background:#eac87f;color:#203427;border:1px solid #eac87f;margin-top:.8rem}.google{background:white;color:#203427;border:1px solid #9eab9e;margin-top:.75rem}.reset{background:none;border:0;color:#315742;text-decoration:underline;padding:.45rem 0}.hint,[role=status]{font-size:.875rem;margin:.45rem 0;line-height:1.4}.hint{color:#536858}[role=status]:empty{display:none}[role=status]{background:#eef2e7;border-radius:8px;padding:.65rem}:focus-visible{outline:2px solid #89652a;outline-offset:3px}@media(max-width:620px){.auth{grid-template-columns:minmax(0,1fr)}.brand-panel{padding:1rem 1.25rem}.brand-panel p{display:none}}\n</style></head><body><main class=\"auth\"><div class=\"brand-panel\"><a class=\"brand\" href=\"/\" aria-label=\"BhooRealty home\">BHOOREALTY</a><p>Find your place in Tirupati.</p></div>\n<section class=\"content\" aria-labelledby=\"account-title\"><h1 id=\"account-title\">Your account</h1>\n<div class=\"modes\" role=\"group\" aria-label=\"Account action\"><button type=\"button\" data-mode=\"login\" aria-pressed=\"true\">Sign in</button><button type=\"button\" data-mode=\"register\" aria-pressed=\"false\">Register</button></div>\n<form><label>Email address<input type=\"email\" name=\"email\" required autocomplete=\"email\"></label><label>Password<input type=\"password\" name=\"password\" required autocomplete=\"current-password\" aria-describedby=\"password-hint\"></label>\n<p id=\"password-hint\" class=\"hint\" hidden>Use at least 8 characters.</p><button type=\"button\" id=\"reset\" class=\"reset\">Forgot password?</button><button name=\"mode\" type=\"submit\" value=\"login\" class=\"primary\">Sign in</button></form>\n<button type=\"button\" id=\"google\" class=\"google\">Continue with Google</button><p role=\"status\" aria-live=\"polite\"></p></section></main><script type=\"module\" src=\"/preview-auth.js\"></script></body></html>";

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
