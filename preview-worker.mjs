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

async function completeOwnerUpgrade(env,user) {
  const ownerEmail=env.OWNER_SETUP_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.email.toLowerCase()!==ownerEmail) return;
  const identity='firebase:'+user.uid;
  // A verified owner email can keep its existing profile. This never replaces an existing owner.
  await env.DB.prepare(`
    UPDATE accounts
    SET role='super_admin', identity=?
    WHERE lower(email)=? AND (identity=? OR identity IS NULL)
      AND suspended=0 AND role IN ('user','client')
      AND NOT EXISTS (SELECT 1 FROM accounts WHERE role='super_admin')
  `).bind(identity,ownerEmail,identity).run();
}

const authScript = `
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
const auth=initializeAuth(initializeApp(${JSON.stringify(config)}),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const form=document.querySelector('form'), status=document.querySelector('[role=status]');
const modes=[...document.querySelectorAll('[data-mode]')];
const passwordInput=form.elements.password;
const passwordToggle=document.querySelector('#password-toggle');
function setPasswordVisible(visible){
 passwordInput.type=visible?'text':'password';
 const label=visible?'Hide password':'Show password';
 passwordToggle.setAttribute('aria-label',label);
 passwordToggle.title=label;
}
passwordToggle.onclick=()=>setPasswordVisible(passwordInput.type==='password');
function setMode(register){
 setPasswordVisible(false);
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
 document.querySelectorAll('button:not([data-history-step])').forEach(b=>b.disabled=true);
 status.textContent='';
 try{await run();}
 catch(error){
  const messages={'auth/unauthorized-domain':'This preview hostname still needs to be added to Firebase Authorized domains.','auth/operation-not-allowed':'Enable this sign-in method in Firebase Authentication.','auth/invalid-credential':'Check your email and password.','auth/email-already-in-use':'An account already uses that email. Try signing in.'};
  status.textContent=messages[error.code]||error.message||'Sign-in failed. Try again.';
 }finally{document.querySelectorAll('button:not([data-history-step])').forEach(b=>b.disabled=false);}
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

const authPage = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Account | BhooRealty</title><style>\n:root{color-scheme:light;font:16px system-ui,sans-serif;color:#1c2e24;background:#f6f3eb}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:clamp(.75rem,4vw,3rem)}.auth{background:#fffefa;border:1px solid #deddd2;border-radius:18px;overflow:hidden;width:min(100%,880px);display:grid;grid-template-columns: minmax(0,.9fr) minmax(0,1.1fr);box-shadow:0 20px 55px #19372916}.brand-panel{background:#173b2d;color:#fff8e9;display:flex;flex-direction:column;justify-content:space-between;gap:3rem;padding:clamp(1.4rem,5vw,3rem)}.brand{color:#f2cc73;text-decoration:none;font-weight:800;letter-spacing:.1em}.brand-panel p{font:clamp(1.5rem,3.7vw,2.6rem)/1.1 Georgia,serif;max-width:12ch;margin:0}.content{padding:clamp(1.25rem,5vw,3rem)}h1{font-size:clamp(1.6rem,4vw,2.3rem);margin:0 0 .9rem;letter-spacing:-.035em}.modes{display:flex;gap:.3rem;background:#edf0e9;border-radius:9px;padding:.25rem;margin-bottom:1.1rem}button,input{font:inherit}button{cursor:pointer}button:disabled{opacity:.65;cursor:wait}.modes button{flex:1;color:#1c2e24;border:0;background:transparent;padding:.55rem;border-radius:7px;font-weight:650}.modes button[aria-pressed=true]{background:#fff;box-shadow:0 1px 4px #10261b26}label{display:grid;gap:.35rem;font-weight:650;margin:.8rem 0}input{width:100%;min-height:45px;padding:.6rem .75rem;background:white;border:1px solid #9eab9e;border-radius:8px;color:inherit}.primary,.google{display:block;width:100%;border-radius:8px;padding:.65rem;font-weight:700;min-height:44px}.primary{background:#eac87f;color:#203427;border:1px solid #eac87f;margin-top:.8rem}.google{background:white;color:#203427;border:1px solid #9eab9e;margin-top:.75rem}.reset{background:none;border:0;color:#315742;text-decoration:underline;padding:.45rem 0}.hint,[role=status]{font-size:.875rem;margin:.45rem 0;line-height:1.4}.hint{color:#536858}[role=status]:empty{display:none}[role=status]{background:#eef2e7;border-radius:8px;padding:.65rem}:focus-visible{outline:2px solid #89652a;outline-offset:3px}@media(max-width:620px){.auth{grid-template-columns:minmax(0,1fr)}.brand-panel{padding:1rem 1.25rem}.brand-panel p{display:none}}\n.panel-logo{display:block;align-self:center;width:clamp(112px,15vw,160px);height:auto;aspect-ratio:1;border-radius:50%;object-fit:contain}.google{display:flex;justify-content:center;align-items:center;gap:.65rem}.google img{flex:none}@media(max-width:620px){.brand-panel{display:flex;flex-direction:row;align-items:center;gap:1rem}.panel-logo{width:48px}}\\n\n.password-field { margin: .8rem 0; }\n.password-field label { margin: 0 0 .35rem; }\n.password-control { position: relative; }\n.password-control input { padding-inline-end: 3rem; }\n.password-control input::-ms-reveal { display: none; }\n#password-toggle {\n position: absolute;\n inset-block: 0;\n inset-inline-end: 1px;\n width: 44px;\n display: grid;\n place-items: center;\n border: 0;\n border-radius: 8px;\n background: transparent;\n color: #315742;\n}\n#password-toggle:hover { background: #edf0e9; }\n#password-toggle .password-slash { visibility: hidden; }\n.password-control input[type=text] + button .password-slash { visibility: visible; }\n.page-navigation{display:flex;gap:.5rem;margin-bottom:.75rem}.page-navigation button{display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid #9eab9e;border-radius:8px;background:#fff;color:#203427}.page-navigation button:disabled{cursor:default}body{background:#f5edf9;color:#211c38}.auth{border-color:#e5d6ef;box-shadow:0 20px 70px #37234424}.brand-panel{background:#211c38;color:#fff7ff}.brand-panel .brand{color:#ffdf00}.primary{background:#ffdf00;border-color:#e2bf00;color:#211c38}.modes{background:#f0e3fb}.google{border-color:#d4bfdc}.auth :focus-visible{outline-color:#7840b5}@media(prefers-reduced-motion:no-preference){@keyframes auth-rise{from{opacity:.3;translate:0 15px}to{opacity:1;translate:0 0}}@keyframes auth-pan{from{opacity:.5;translate:-10px 0}to{opacity:1;translate:0 0}}.auth{animation:auth-rise 520ms ease-out backwards}.brand-panel{animation:auth-pan 560ms 70ms ease-out backwards}.content{animation:auth-rise 520ms 140ms ease-out backwards}}.account-back,.account-policy-links a{color:#63338c;font-weight:650;text-underline-offset:.22em}.account-back{display:inline-block;margin:0 0 .75rem}.account-policy-links{display:flex;flex-wrap:wrap;gap:.4rem 1.15rem;margin-top:1rem}.account-back:hover,.account-policy-links a:hover{text-decoration:underline}</style></head><body><main class=\"auth\"><div class=\"brand-panel\"><a class=\"brand\" href=\"/\" aria-label=\"BhooRealty home\">BHOOREALTY</a><img class=\"panel-logo\" alt=\"BhooRealty Tirupati logo\" width=\"160\" height=\"160\" src=\"data:image/webp;base64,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\"><p>Find your place in Tirupati.</p></div>\n<section class=\"content\" aria-labelledby=\"account-title\"><nav class=\"page-navigation\" aria-label=\"Page history\"><button type=\"button\" class=\"icon-action\" data-history-step=\"back\" aria-label=\"Back\" title=\"Back\" disabled><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M19 12H5m7 7-7-7 7-7\"/></svg></button><button type=\"button\" class=\"icon-action\" data-history-step=\"forward\" aria-label=\"Forward\" title=\"Forward\" disabled><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 12h14m-7-7 7 7-7 7\"/></svg></button></nav><a class=\"account-back\" href=\"/properties\">Back to properties</a><h1 id=\"account-title\">Your account</h1>\n<div class=\"modes\" role=\"group\" aria-label=\"Account action\"><button type=\"button\" data-mode=\"login\" aria-pressed=\"true\">Sign in</button><button type=\"button\" data-mode=\"register\" aria-pressed=\"false\">Register</button></div>\n<form><label>Email address<input type=\"email\" name=\"email\" required autocomplete=\"email\"></label><div class=\"password-field\"><label for=\"account-password\">Password</label><div class=\"password-control\"><input id=\"account-password\" type=\"password\" name=\"password\" required autocomplete=\"current-password\" aria-describedby=\"password-hint\"><button type=\"button\" id=\"password-toggle\" aria-controls=\"account-password\" aria-label=\"Show password\" title=\"Show password\"><svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/><path class=\"password-slash\" d=\"m3 3 18 18\"/></svg></button></div></div>\n<p id=\"password-hint\" class=\"hint\" hidden>Use at least 8 characters.</p><button type=\"button\" id=\"reset\" class=\"reset\">Forgot password?</button><button name=\"mode\" type=\"submit\" value=\"login\" class=\"primary\">Sign in</button></form>\n<button type=\"button\" id=\"google\" class=\"google\"><img src=\"https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg\" width=\"20\" height=\"20\" alt=\"\" aria-hidden=\"true\">Continue with Google</button><p role=\"status\" aria-live=\"polite\"></p><nav class=\"account-policy-links\" aria-label=\"Site policies\"><a href=\"/terms-and-conditions\">Terms</a><a href=\"/privacy-policy\">Privacy Policy</a></nav></section></main><script>const historyControls=[...document.querySelectorAll('[data-history-step]')];\nfunction updateHistoryControls(){\n const navigation=window.navigation;\n for(const button of historyControls){\n   const back=button.dataset.historyStep==='back';\n   button.disabled=navigation?(back?!navigation.canGoBack:!navigation.canGoForward):back&&history.length<2;\n }\n}\nfor(const button of historyControls){\n button.addEventListener('click',()=>history.go(button.dataset.historyStep==='back'?-1:1));\n}\nwindow.navigation?.addEventListener('currententrychange',updateHistoryControls);\nwindow.addEventListener('pageshow',updateHistoryControls);\nupdateHistoryControls();\n</script><script type=\"module\" src=\"/preview-auth.js\"></script></body></html>";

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
        await completeOwnerUpgrade(env,user);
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
