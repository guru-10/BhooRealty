const roles = ['super_admin','admin','employee','user','client'];
const types = ['Villa','Apartment','Open Plot'];
const defaults = {heading:'Find a home for a brighter tomorrow.',intro:'Discover villas, apartments and open plots in and around Tirupati.', contact:'919014323131', youtube:'https://www.youtube.com/@bhoorealty'};
const json = (value,status=200) => Response.json(value,{status,headers:{'cache-control':'no-store'}});
const assert = (ok,message,status=400) => {if(!ok) throw Object.assign(new Error(message),{status});};
const str = (v,max=200) => String(v??'').trim().slice(0,max);
const url = v => {try {const u=new URL(v);return u.protocol==='https:' ? u.href : '';}catch{return '';}};
const profileComplete=a=>!!(a?.city?.trim() && a.profile_answer?.trim());
const sample = [
 ['villa','Contemporary Villa','Chandragiri','Villa',14500000,'1600585154526-990dced4db0d'],
 ['apartment','Modern Apartment Living','Tirupati West','Apartment',6800000,'1545324418-cc1a3fa10c00'],
 ['plot','Open Plot Opportunity','Renigunta','Open Plot',3200000,'1500382017468-9049fed747ef']
].map(([id,title,area,type,price,photo])=>({id:'sample-'+id,title,area,type,price,city:'Tirupati',pictures:JSON.stringify(['https://images.unsplash.com/photo-'+photo+'?auto=format&fit=crop&w=1000&q=85']),description:'Illustrative listing. Contact BhooRealty for current availability.',status:'sample'}));

function database(env){
 const db=env.DB;
 assert(db,'Database binding is unavailable.',503);
 const query=(sql,...args)=>db.prepare(sql).bind(...args);
 return {db,query,all:async(sql,...args)=>(await query(sql,...args).all()).results,
   first:(sql,...args)=>query(sql,...args).first(),run:(sql,...args)=>query(sql,...args).run()};
}

async function session(req,env,store){
 const {first,run}=store;
 const id=req.headers.get('oai-authenticated-user-id');
 const email=str(req.headers.get('oai-authenticated-user-email')).toLowerCase();
 let me=id ? await first('SELECT * FROM accounts WHERE identity=?',id) : null;
 if(id && email && !me){
   await run('UPDATE accounts SET identity=? WHERE lower(email)=? AND identity IS NULL',id,email);
   me=await first('SELECT * FROM accounts WHERE identity=?',id);
 }
 return {id,email,me};
}
const isManager=me=>me?.role==='super_admin'||(me?.role==='admin'&&me.admin_enabled===1);
const defaultBudgets=[3000000,5000000,7500000,10000000,20000000];
async function readSettings(store){
 const row=await store.first('SELECT heading,intro,contact,youtube,website_copy,budget_options,landing_video,contact_region,navigation FROM settings WHERE id=1');
 const copy=JSON.parse(row?.website_copy??'{}');
 const menus=row?.navigation?JSON.parse(row.navigation):[
   {label:copy.menu_home||'Home',href:'/'},{label:copy.menu_properties||'Properties',href:'/properties'},
   {label:copy.menu_about||'About',href:'/#about'},{label:copy.menu_contact||'Contact',href:'/#contact'}
 ];
 const featured=Array.isArray(copy.featured_listing_ids)?copy.featured_listing_ids:[];
 return {...defaults,...row,copy,menus,featured,budgets:row?JSON.parse(row.budget_options):defaultBudgets};
}
const readLocations=store=>store.all('SELECT city,area FROM website_locations ORDER BY city,area');

const readListings=async store=>{
 const listings=await store.all("SELECT id,title,city,area,type,price,pictures,cover,video,price_unit,area_sqft,price_onwards,units,status FROM listings WHERE status='published' ORDER BY created_at DESC");
 return listings;
};
const readListing=(store,key)=>store.first("SELECT * FROM listings WHERE id=? AND status='published'",key);

function renderCatalog(html,listings,locations,settings,params,landing){
 const city=params.get('city')||'';
 const area=params.get('area')||'';
 const type=params.get('type')||'';
 const budget=Number(params.get('budget'))||0;
 const matches=listings.filter(p=>(!city||p.city===city)&&(!area||p.area===area)&&
   (!type||p.type===type)&&(!budget||(p.status==='sample'||canEnquire(p))&&total(p)!==null&&total(p)<=budget));
 const selected=settings.featured.map(id=>matches.find(p=>p.id===id)).filter(Boolean);
 const visible=landing?(settings.featured.length?selected:matches).slice(0,3):matches;
 const count=visible.length;
 const results=count?count+(count===1?' property':' properties')+
   (visible.every(p=>p.status==='sample')?' · Example listings':''):'No properties match these filters.';
 const cards=visible.map(p=>{
   const image=cover(p), path=esc(propertyUrl(p.id));
   return '<article class="property"><div class="propertyPhoto">'+
     (image?'<img loading="lazy" decoding="async" src="'+esc(image)+'" alt="'+esc(p.title)+'">':'')+
     '<span class="status">'+esc(p.type)+'</span></div><div class="propertyInfo"><h3>'+esc(p.title)+
     '</h3><p class="place">'+esc(p.area+', '+p.city)+'</p><div class="priceRow">'+priceSummary(p)+
     '</div>'+reraDetails(p)+'<div class="card-actions"><a class="textLink" href="'+path+'">View property</a>'+
     propertyAction('Share','share',p)+'</div></div></article>';
 }).join('');
 const cities=[...new Set(locations.map(p=>p.city))].sort();
 const areas=[...new Set(locations.filter(p=>p.area&&(!city||p.city===city)).map(p=>p.area))].sort();
 const filtered=Boolean(city||area||type||budget);
 if(!filtered)html=html.replace(/<a class="textLink clear-filters"[^>]*>[\s\S]*?<\/a>/,'');
 return html.replace('<!-- listing-count -->',results)
   .replace('<!-- listing-cards -->',()=>cards)
   .replace('<!-- more-properties -->',landing?'<div class="view-more-properties"><a class="goldBtn" href="/properties">View more properties</a></div>':'')
   .replace('<!-- city-options -->',()=>options(cities,city))
   .replace('<!-- area-options -->',()=>options(areas,area))
   .replace('<!-- budget-options -->',()=>options(settings.budgets.map(value=>[String(value),money(value)]),params.get('budget')))
   .replace(/(<select name="(type|budget)">)([\s\S]*?)(<\/select>)/g,(_,start,name,body,end)=>
     start+body.replace(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g,(option,value,label)=>
       (value??label)===params.get(name)?option.replace('<option','<option selected'):option)+end);
}

const accountColumns='id,name,email,phone,phone_region,role,assigned_to,target,employee_info,admin_enabled,suspended,city,profile_answer';
const enquiriesJoin='FROM enquiries e JOIN listings l ON e.property=l.id JOIN accounts a ON a.id=e.buyer';

async function dashboardPage(store,selectSql,from,where,bindings,order,params){
 const size=25;
 const requested=Number(params.get('page'));
 const total=(await store.first('SELECT COUNT(*) AS n '+from+where,...bindings)).n;
 const pages=Math.max(1,Math.ceil(total/size));
 const page=Number.isSafeInteger(requested)?Math.min(pages,Math.max(1,requested)):1;
 const items=await store.all('SELECT '+selectSql+' '+from+where+' ORDER BY '+order+' LIMIT ? OFFSET ?',...bindings,size,(page-1)*size);
 return {total,pages,page,size,items};
}
async function managementDashboard(store,me,view,params){
 const {all,first}=store;
 const owner=me.role==='super_admin';
 const result={listings:[],accounts:[],enquiries:[],saved:[]};
 const id=str(params.get('id'));
 if(owner){
   result.pendingReviewCount=(await first("SELECT COUNT(*) AS n FROM listings WHERE status='pending'")).n;
   if(view==='settings')result.featuredChoices=await all("SELECT id,title,city FROM listings WHERE status='published' ORDER BY title COLLATE NOCASE,id");
 }
 if(view==='overview'){
   const [accounts,listings,enquiries]=await Promise.all([
     all("SELECT role,COUNT(*) AS n FROM accounts WHERE id != 'preview-catalog' GROUP BY role"),
     all('SELECT status,COUNT(*) AS n FROM listings WHERE status != \'deleted\' GROUP BY status'),
     first('SELECT COUNT(*) AS n FROM enquiries')
   ]);
   result.summary={accounts:Object.fromEntries(accounts.map(x=>[x.role,x.n])),listings:Object.fromEntries(listings.map(x=>[x.status,x.n])),enquiries:enquiries.n};
 }else if(view==='accounts'){
   const kind=params.get('role');
   const q=str(params.get('q'),100);
   const filter=kind==='user'||kind==='client'?'role=?':kind==='staff'?"role NOT IN ('user','client')":'1=1';
   const bindings=kind==='user'||kind==='client'?[kind]:[];
   if(q)bindings.push(q,q,q,q);
   result.directory=await dashboardPage(store,accountColumns,'FROM accounts'," WHERE id != 'preview-catalog' AND ("+filter+')'+
     (q?' AND (instr(lower(name),lower(?)) OR instr(lower(email),lower(?)) OR instr(phone,?) OR instr(lower(city),lower(?)))':''),bindings,'name COLLATE NOCASE,id',params);
 }else if(view==='properties'){
   const columns='id,title,city,area,price,price_unit,area_sqft,price_onwards,units,status';
   const order='created_at DESC,id DESC';
   if(owner){
     const reviewParams=new URLSearchParams({page:params.get('review_page')||'1'});
     [result.properties,result.pendingProperties]=await Promise.all([
       dashboardPage(store,columns,'FROM listings'," WHERE status NOT IN ('pending','deleted')",[],order,params),
       dashboardPage(store,columns,'FROM listings'," WHERE status='pending'",[],order,reviewParams)
     ]);
   }else result.properties=await dashboardPage(store,columns,'FROM listings'," WHERE status!='deleted'",[],order,params);
 }else if(view==='enquiries'){
   result.activity=await dashboardPage(store,'e.id,e.created_at,l.title,a.name AS buyer_name',enquiriesJoin,'',[],'e.created_at DESC,e.id DESC',params);
 }else if((view==='account'&&!owner||view==='suspend'&&owner)&&id){
   const row=await first('SELECT '+accountColumns+" FROM accounts WHERE id=? AND id!='preview-catalog'",id);
   if(row)result.accounts=[row];
 }else if(view==='listing'&&!owner||view==='settings'&&owner){
   const key=view==='settings'?str(params.get('edit')):id;
   const listing=key&&key!=='new'?await first('SELECT l.*, a.role AS owner_role FROM listings l JOIN accounts a ON a.id=l.owner WHERE l.id=? AND l.status != \'deleted\'',key):null;
   if(listing)result.listings=[listing];
 }
 return result;
}

async function readDashboard(store,me,view="overview",params=new URLSearchParams()){
 if(isManager(me))return managementDashboard(store,me,view,params);
 const {all}=store;
 const employee=me.role==='employee';
 const [listings,accounts,enquiries,saved]=await Promise.all([
   employee ? all('SELECT l.* FROM listings l JOIN accounts a ON l.owner=a.id WHERE (a.assigned_to=? OR l.owner=?) AND l.status != \'deleted\'',me.id,me.id) : all('SELECT * FROM listings WHERE owner=? AND status != \'deleted\'',me.id),
   employee ? all("SELECT id,name,email,phone,phone_region,role,suspended FROM accounts WHERE assigned_to=?",me.id) : [],
   all(`SELECT e.*, l.title, a.name AS buyer_name FROM enquiries e JOIN listings l ON e.property=l.id JOIN accounts a ON a.id=e.buyer WHERE e.buyer=? ORDER BY e.created_at DESC`,me.id),
   canOptIn(me.role)?all("SELECT l.id,l.title,l.city,l.area,l.type,l.price,l.price_unit,l.area_sqft,l.price_onwards,l.units,l.status FROM saved_properties s JOIN listings l ON l.id=s.property_id WHERE s.account_id=? AND l.status IN ('published','completed') ORDER BY s.saved_at DESC",me.id):[]
 ]);
 return {listings,accounts,enquiries,saved};
}

async function pageData(req,env,{catalog=false,key=null,dashboard=false,account=false,view="overview",params=new URLSearchParams()}={}){
 const store=database(env);
 const user=session(req,env,store);
 const [{id,email,me},settings,listings,property,dashboardData,locations]=await Promise.all([
   user,readSettings(store),catalog?readListings(store):null,key?readListing(store,key):null,
   dashboard?user.then(({me})=>me&&!me.suspended?readDashboard(store,me,view,params):null):null,
   dashboard&&view==='settings'?store.all('SELECT city,area FROM website_locations UNION SELECT DISTINCT city,area FROM listings ORDER BY city,area'):catalog?readLocations(store):[]
 ]);
 const needsOwner=account && !me && !!id && !!env.OWNER_SETUP_EMAIL && email===env.OWNER_SETUP_EMAIL.toLowerCase() &&
   !await store.first("SELECT id FROM accounts WHERE role='super_admin'");
 const saved=key&&me&&canOptIn(me.role)&&!me.suspended?
   !!await store.first('SELECT 1 FROM saved_properties WHERE account_id=? AND property_id=?',me.id,key):false;
 const profile=me?{profileComplete:profileComplete(me),id:me.id,name:me.name,email:me.email,phone:me.phone,phone_region:me.phone_region,role:me.role,opt_in:me.opt_in,city:me.city,profile_answer:me.profile_answer,suspended:me.suspended,admin_enabled:me.admin_enabled,target:me.target,employee_info:me.employee_info}:null;
 return {me:profile,signedIn:!!id,email:me?undefined:email,needsOwner,settings,listings,property,dashboardData,saved,locations};
}

async function resolveMapsPin(value){
 let address=mapsAddress(value);
 for(let redirects=0;address&&isShortMapsLink(address)&&redirects<3;redirects++){
   try{
     const response=await fetch(address.href,{redirect:'manual',signal:AbortSignal.timeout(2500)});
     const location=response.headers.get('location');
     await response.body?.cancel();
     if(response.status<300||response.status>=400||!location)return '';
     address=mapsAddress(new URL(location,address).href);
   }catch{return '';}
 }
 return address?mapPin(address):'';
}
async function api(req,env,u) {
 const path=u.pathname.slice(5);
 if(req.method==='GET'){
   if(path==='home'){
     const data=await pageData(req,env,{catalog:true,account:true});
     assert(data.signedIn,'Sign in first.',401);
     return json(data);
   }
   const store=database(env);
   if(path==='session'){
     const {id,me}=await session(req,env,store);
     return json({signedIn:!!id,accountId:me?.id??null,profileComplete:profileComplete(me),suspended:!!me?.suspended});
   }
   if(path==='listing'){
     const {id}=await session(req,env,store);
     assert(id,'Sign in first.',401);
     const listing=await readListing(store,u.searchParams.get('id'));
     assert(listing,'Property unavailable.',404);
     return json(listing);
   }
   assert(path==='dashboard','Page unavailable.',404);
   const {me}=await session(req,env,store);
   assert(me,'Create your profile first.',401);
   assert(!me.suspended,'This account is suspended.',403);
   return json(await readDashboard(store,me));
 }
 const store=database(env);
 const {first,run}=store;
 const [{id,email,me},settings]=await Promise.all([session(req,env,store),readSettings(store)]);
 const owner=me?.role==='super_admin', manager=isManager(me), employee=me?.role==='employee';
 assert(req.method==='POST','Method unavailable.',405);
 assert(id,'Sign in first.',401);
 assert(req.headers.get('origin')===u.origin,'Invalid request origin.',403);
 if(!['register','profile'].includes(path)){
   assert(me,'Create your profile first.',401);
   assert(!me.suspended,'This account is suspended.',403);
   assert(profileComplete(me),'Complete your profile first.',403);
 }
 if(path==='upload'){
   assert(manager||employee||me?.role==='client','Listing access required.',403);
   assert(env.BUCKET,'Image uploads are unavailable.',503);
   const mime=req.headers.get('content-type');
   assert(['image/jpeg','image/png','image/webp','image/avif'].includes(mime),'Use a JPEG, PNG, WebP or AVIF image.');
   assert(Number(req.headers.get('content-length'))<=2000000,'Each image must be 2 MB or smaller.');
   const bytes=await req.arrayBuffer();
   assert(bytes.byteLength>0 && bytes.byteLength<=2000000,'Each image must be 2 MB or smaller.');
   const key=crypto.randomUUID();
   await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});
   return json({url:u.origin+'/media/'+key});
 }
 assert(req.headers.get('content-type')?.startsWith('application/json'),'Expected JSON.');
 const body=await req.json();
 const name=str(body.name,100);
 const region=str(body.phone_region,3).toUpperCase();
 const code=Object.hasOwn(CALLING_CODES,region)?CALLING_CODES[region]:'';
 const input=str(body.phone,24);
 let digits=input.replace(/[^0-9]/g,'');
 if(region==='IN'&&/^0\d{10}$/.test(digits))digits=digits.slice(1);
 const phone=region?code+digits:digits.replace(/^0(?=\d{10}$)/,'').replace(/^(\d{10})$/,'91$1');
 const validProfile=()=>assert(name && /^[0-9 ()-]+$/.test(input) &&
   (region?!!code && /^[1-9]\d{6,14}$/.test(phone) && digits.length>=4:/^[1-9]\d{9,14}$/.test(phone)),
   'Enter a name, country code and valid mobile number.');
 if(path==='register'){
   assert(!me,'You already have an account.');
   validProfile();
   assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'A valid sign-in email is required.');
   let role=body.role;
   if(role==='super_admin'){
     assert(env.OWNER_SETUP_EMAIL && email===env.OWNER_SETUP_EMAIL.toLowerCase(),'Owner setup requires the configured Site owner email.',403);
     assert(!await first("SELECT id FROM accounts WHERE role='super_admin'"),'The owner profile already exists.',409);
   } else assert(['user','client'].includes(role),'Select Buyer or Client.');
   await run('INSERT INTO accounts(id,identity,name,email,phone,phone_region,role,opt_in) VALUES(?,?,?,?,?,?,?,?)',crypto.randomUUID(),id,name,email,phone,region,role,canOptIn(role)&&body.opt_in?1:0);
   return json({ok:true});
 }
 assert(me,'Create your profile first.',401);
 if(path==='profile'){
   validProfile();
   assert(!me.suspended,'This account is suspended.',403);
   const city=str(body.city,100), answer=str(body.profile_answer,500);
   assert(city && answer,'Enter your city and answer the profile question.');
   const saved=await run('UPDATE accounts SET name=?,phone=?,phone_region=?,opt_in=?,city=?,profile_answer=? WHERE id=? AND suspended=0',name,phone,region||me.phone_region,canOptIn(me.role)&&body.opt_in?1:0,city,answer,me.id);
   assert(saved.meta.changes,'Your profile could not be saved.',409);
   return json({ok:true,profileComplete:true});
 } else if(path==='account'){
   const role=body.role;
   assert((owner && role==='admin') || (manager && ['employee','client'].includes(role)) || (employee && role==='client'),'Account creation is restricted.',403);
   validProfile();
   const address=str(body.email).toLowerCase();
   assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address),'Enter a valid sign-in email.');
   assert(!await first('SELECT id FROM accounts WHERE lower(email)=?',address),'An account already uses this email.',409);
   await run('INSERT INTO accounts(id,name,email,phone,phone_region,role,assigned_to,target,employee_info) VALUES(?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),name,address,phone,region,role,employee?me.id:null,Math.max(0,Number.parseInt(body.target)||0),str(body.employee_info,500));
 } else if(path==='account-update'){
   assert(manager&&!owner,'Account details cannot be edited from this role.',403);
   const a=await first('SELECT * FROM accounts WHERE id=?',str(body.id));
   assert(a && !['admin','super_admin'].includes(a.role),'This account is protected.',403);
   validProfile();
   await run('UPDATE accounts SET name=?,phone=?,phone_region=?,target=?,employee_info=?,admin_enabled=? WHERE id=?',name,phone,region||a.phone_region,Math.max(0,Number.parseInt(body.target)||0),str(body.employee_info,500),a.role==='admin'?(body.admin_enabled?1:0):a.admin_enabled,a.id);
 } else if(path==='suspend-account'){
   assert(owner,'Super Admin access required.',403);
   const result=await run("UPDATE accounts SET suspended=1 WHERE id=? AND role!='super_admin'",str(body.id));
   assert(result.meta.changes,'Account unavailable.',404);
 } else if(path==='settings'){
   assert(owner,'Super Admin access required.',403);
   assert(Array.isArray(body.budgets),'Choose budget amounts using the budget editor.');
   const budgets=[...new Set(body.budgets)].sort((a,b)=>a-b);
   assert(budgets.length<=30 && budgets.every(value=>Number.isSafeInteger(value)&&value>0),'Enter up to 30 positive budget amounts in rupees.');
   const video=str(body.landing_video,2000);
   assert(!video||url(video),'Enter a valid HTTPS landing-page video link.');
   assert(body.copy&&typeof body.copy==='object'&&!Array.isArray(body.copy),'Invalid page text.');
   const copy={...settings.copy};
   for(const key of Object.keys(DEFAULT_COPY)){
     if(/^(filter|menu)_/.test(key)||!Object.hasOwn(body.copy,key))continue;
     const value=str(body.copy[key],1200);
     if(value&&value!==DEFAULT_COPY[key])copy[key]=value;
     else delete copy[key];
   }
   assert(Array.isArray(body.menus)&&body.menus.length>0&&body.menus.length<=12,'Add between 1 and 12 menu links.');
   const menus=body.menus.map(item=>{
     const label=str(item?.label,60), href=str(item?.href,1200);
     const local=/^\/(?!\/)[^\\\s\x00-\x1f\x7f]*$/.test(href);
     assert(label&&(local||url(href)),'Add a label and a valid site path or HTTPS URL for each menu link.');
     return {label,href};
   });
   const featured=[body.featured_1,body.featured_2,body.featured_3].map(id=>str(id,100)).filter(Boolean);
   assert(new Set(featured).size===featured.length,'Choose a different property for each featured slot.');
   const approved=await Promise.all(featured.map(id=>first("SELECT id FROM listings WHERE id=? AND status='published'",id)));
   assert(approved.every(Boolean),'Only approved listings can be featured.');
   copy.featured_listing_ids=featured;
   const region=str(body.contact_region,2);
   const localNumber=str(body.contact_number,24).replace(/[ ()-]/g,'').replace(region==='IN'?/^0(?=\d{10}$)/:/^$/, '');
   const contact=Object.hasOwn(CALLING_CODES,region)?CALLING_CODES[region]+localNumber:'';
   assert(/^\d{4,14}$/.test(localNumber)&&/^[1-9]\d{6,14}$/.test(contact),'Choose a country code and enter a valid business WhatsApp number.');
   await run(`INSERT INTO settings(id,heading,intro,contact,youtube,website_copy,budget_options,landing_video,contact_region,navigation) VALUES(1,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET heading=excluded.heading,intro=excluded.intro,contact=excluded.contact,youtube=excluded.youtube,website_copy=excluded.website_copy,budget_options=excluded.budget_options,landing_video=excluded.landing_video,contact_region=excluded.contact_region,navigation=excluded.navigation`,
   str(body.heading,100)||settings.heading,str(body.intro,280)||settings.intro,contact,url(str(body.youtube,500))||settings.youtube,
   JSON.stringify(copy),JSON.stringify(budgets),video,region,JSON.stringify(menus));
 } else if(path==='website-location'){
   assert(owner,'Super Admin access required.',403);
   const city=str(body.city,100), area=str(body.area,100);
   assert(city,'Enter a city name.');
   const existing=await first('SELECT city FROM website_locations WHERE city=? UNION ALL SELECT city FROM listings WHERE city=? COLLATE NOCASE LIMIT 1',city,city);
   await run('INSERT OR IGNORE INTO website_locations(city,area) VALUES(?,?)',existing?.city||city,area);
 } else if(path==='save-listing'||path==='website-listing'){
   assert(path==='website-listing'?owner:!owner&&(manager||employee||me.role==='client'),'Listing access required.',403);
   const existing=body.id? await first('SELECT * FROM listings WHERE id=? AND status != \'deleted\'',str(body.id)):null;
   if(body.id) assert(existing,'Property unavailable.',404);
   const ownerEmail=str(body.owner_email).toLowerCase();
   const target=!existing&&manager&&ownerEmail?
     await first("SELECT * FROM accounts WHERE lower(email)=? AND role='client'",ownerEmail):
     await first('SELECT * FROM accounts WHERE id=?',existing?.owner || str(body.owner) || me.id);
   assert(target && (manager || target.id===me.id || (employee && target.assigned_to===me.id)),'This listing is restricted.',403);
   const title=str(body.title,140), city=str(body.city,100), area=str(body.area,100), type=str(body.type);
   const pictures=(Array.isArray(body.pictures)?body.pictures:[]).slice(0,8).map(v=>url(str(v,2000))).filter(Boolean);
   const description=str(body.description,4000);
   assert(title && city && area && description && types.includes(type),'Enter complete property details.');
   const canPublish=owner||(manager&&target.role!=='client');
   const clientSubmission=me.role==='client';
   const status=clientSubmission?'pending':manager&&['pending','rejected'].includes(existing?.status)?existing.status:canPublish&&['draft','published','completed','archived'].includes(body.status)
     ? body.status : body.status==='draft'?'draft':'pending';
   function validatedPrice(mode,amount,size,requireArea=false){
     const price=Number(amount);
     const area=size===''||size==null?null:Number(size);
     assert(pricingModes.some(([key])=>key===mode)&&Number.isSafeInteger(price)&&price>0,'Enter a valid pricing mode and positive price.');
     // The legacy area_sqft column stores Ankanam counts when the rate unit is Ankanam.
     assert(area===null||Number.isFinite(area)&&area>0&&area<=1e9,'Enter a valid area in the selected unit.');
     assert(!requireArea||!rateUnits[mode]||area!==null,'Enter the unit area for unit-rate pricing.');
     return {mode,price,area_sqft:area};
   }
   // Older clients may omit units; preserve inventory on such edits.
   const submittedUnits=body.units??unitsOf(existing||{});
   assert(Array.isArray(submittedUnits)&&submittedUnits.length<=100,'Add up to 100 flats or plots per property.');
   const labels=new Set();
   const units=submittedUnits.map(unit=>{
     const label=str(unit?.label,80);
     assert(label&&!labels.has(label.toLowerCase()),'Enter a unique flat or plot label for each unit.');
     labels.add(label.toLowerCase());
     assert(typeof unit.sold==='boolean','Choose an availability status for each unit.');
     return {label,sold:unit.sold,...validatedPrice(unit.mode,unit.price,unit.area_sqft,true)};
   });
   const available=units.filter(unit=>!unit.sold);
   const basis=(available.length?available:units).reduce((lowest,unit)=>
     !lowest||total(unitPrice(unit))<total(unitPrice(lowest))?unit:lowest,null)||
     validatedPrice(body.price_unit??'total',body.price,body.area_sqft);
   const price=unitPrice(basis);
   const cover=url(str(body.cover,2000));
   assert(!body.cover||cover,'Use a valid HTTPS cover image URL.');
   if(!existing||clientSubmission){
     const images=[...new Set([cover,...pictures].filter(Boolean))];
     assert(images.length>=4,'Upload at least four distinct property photos.');
     assert(env.BUCKET,'Image uploads are unavailable.',503);
     const objects=await Promise.all(images.map(image=>{
       const address=new URL(image);
       const match=address.pathname.match(/^\/media\/([0-9a-f-]{36})$/i);
       return address.origin===u.origin&&!address.search&&!address.hash&&match?env.BUCKET.head(match[1]):null;
     }));
     assert(objects.every(object=>object&&object.size>0&&object.size<=2000000&&
       ['image/jpeg','image/png','image/webp','image/avif'].includes(object.httpMetadata?.contentType)),
       'Upload each photo through BhooRealty and keep it at 2 MB or smaller.');
   }
   // The video column accepts the original single URL or a JSON array of ordered URLs.
   const submittedVideos=body.videos??(Object.hasOwn(body,'video')?[body.video]:propertyVideos(existing||{}));
   assert(Array.isArray(submittedVideos)&&submittedVideos.length<=8,'Add up to eight video links.');
   const videos=[...new Set(submittedVideos.map(value=>{
     assert(typeof value==='string'&&value.length<=2000,'Enter a valid video link.');
     const normalized=url(value.trim());
     assert(!value.trim()||normalized,'Use HTTPS video links.');
     return normalized;
   }).filter(Boolean))];
   const savedMap=propertyMedia(existing||{}).map;
   let map=savedMap;
   if(Object.hasOwn(body,'map_link')){
     const linkText=String(body.map_link??'').trim();
     assert(linkText.length<=4000,'The Google Maps link is too long.');
     if(!linkText)map=null;
     else if(linkText!==savedMap?.link){
       const pin=await resolveMapsPin(linkText);
       assert(pin,'Paste the Google Maps share link for a dropped pin, or a Google Maps URL with latitude and longitude.');
       map={link:linkText,pin};
     }
   }
   let rera=propertyMedia(existing||{}).rera;
   if(Object.hasOwn(body,'rera_number')||Object.hasOwn(body,'rera_url')){
     const number=str(body.rera_number,100);
     const authority=str(body.rera_url,2000);
     const website=url(authority);
     assert((!number&&!authority)||(number&&website),'Provide both the RERA registration number and the authority HTTPS website, or leave both blank.');
     rera=number?{number,website}:null;
   }
   const video=map||rera?JSON.stringify({videos,map,rera}):videos.length>1?JSON.stringify(videos):videos[0]||'';
   const values=[title,city,area,type,price.price,description,JSON.stringify(pictures),video,status,cover,price.price_unit,price.area_sqft,Number(price.price_onwards),JSON.stringify(units)];
   if(existing){
     const saved=await run('UPDATE listings SET title=?,city=?,area=?,type=?,price=?,description=?,pictures=?,video=?,status=?,cover=?,price_unit=?,area_sqft=?,price_onwards=?,units=? WHERE id=? AND status != \'deleted\'',...values,existing.id);
     assert(saved.meta.changes,'Property unavailable.',404);
   }
   else await run('INSERT INTO listings(id,owner,title,city,area,type,price,description,pictures,video,status,cover,price_unit,area_sqft,price_onwards,units) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),target.id,...values);
   if(clientSubmission){
     if(env.RESEND_API_KEY&&env.LISTING_EMAIL_FROM&&env.OWNER_SETUP_EMAIL){
       try{
         const delivery=await fetch('https://api.resend.com/emails',{
           method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
           body:JSON.stringify({from:env.LISTING_EMAIL_FROM,to:[env.OWNER_SETUP_EMAIL],
             subject:'BhooRealty property pending review',
             text:title+' was submitted for approval. Review it at '+u.origin+'/dashboard/properties#dashboard-pending-review'}),
           signal:AbortSignal.timeout(4000)
         });
         if(!delivery.ok)console.warn('Property review email failed',delivery.status);
       }catch{console.warn('Property review email failed');}
     }
     return json({ok:true,submittedForApproval:true});
   }
 } else if(path==='delete-listing'){
   assert(owner,'Super Admin access required.',403);
   // Keep the original row so historical enquiries remain available.
   const removed=await run("UPDATE listings SET status='deleted' WHERE id=? AND status!='deleted'",str(body.id));
   assert(removed.meta.changes,'Property unavailable.',404);
 } else if(path==='review-listing'){
   assert(owner,'Super Admin access required.',403);
   assert(['approve','reject'].includes(body.decision),'Choose Approve or Reject.');
   const status=body.decision==='approve'?'published':'rejected';
   const result=await run("UPDATE listings SET status=? WHERE id=? AND status='pending'",status,str(body.id));
   assert(result.meta.changes,'This property is no longer pending review.',409);
 } else if(path==='saved-property'){
   assert(canOptIn(me.role),'Saving properties is available to Buyers and Clients.',403);
   const propertyId=str(body.id);
   assert(typeof body.saved==='boolean','Choose Save or Remove.');
   if(body.saved){
     const property=await first("SELECT id FROM listings WHERE id=? AND status='published'",propertyId);
     assert(property,'This property is unavailable.',404);
     await run('INSERT OR IGNORE INTO saved_properties(account_id,property_id) VALUES(?,?)',me.id,propertyId);
   }else await run('DELETE FROM saved_properties WHERE account_id=? AND property_id=?',me.id,propertyId);
   return json({ok:true,saved:body.saved});
 } else if(path==='enquire'){
   assert(me.role==='user','Use a Buyer account to enquire.',403);
   const property=await first("SELECT * FROM listings WHERE id=? AND status='published'",str(body.id));
   assert(property&&canEnquire(property),'This property has no available units.',404);
   const link=u.origin+'/properties/'+encodeURIComponent(property.id);
   const whatsapp=enquiryWhatsApp(settings.contact,property.title,link,me.name);
   await run('INSERT OR IGNORE INTO enquiries(id,buyer,property) VALUES(?,?,?)',crypto.randomUUID(),me.id,property.id);
   return json({ok:true,whatsapp});
 } else assert(false,'Action unavailable.',404);
 return json({ok:true});
}

export default {async fetch(req,env){
 const u=new URL(req.url);
 try{
   if(u.pathname.startsWith('/api/')) return await api(req,env,u);
   const assetHeaders={'cache-control':'public,max-age=31536000,immutable','x-content-type-options':'nosniff'};
   if(u.pathname===CLIENT_PATH) return new Response(CLIENT,{headers:{...assetHeaders,'content-type':'text/javascript; charset=utf-8'}});
   if(u.pathname===LOGO_PATH) return new Response(Uint8Array.from(atob(LOGO),ch=>ch.charCodeAt(0)),{headers:{...assetHeaders,'content-type':'image/webp'}});
   if(u.pathname==='/client.js') return new Response(CLIENT,{headers:{'cache-control':'no-cache','content-type':'text/javascript; charset=utf-8'}});
   if(/^\/media\/[a-f0-9-]{36}$/.test(u.pathname)){
     const image=await env.BUCKET?.get(u.pathname.slice(7));
     if(!image) return new Response('Image unavailable',{status:404});
     const headers=new Headers({'cache-control':'public,max-age=86400','x-content-type-options':'nosniff'});
     image.writeHttpMetadata(headers);
     return new Response(image.body,{headers});
   }
   const oldProperty=u.pathname==='/' && u.searchParams.get('property');
   if(oldProperty) return Response.redirect(u.origin+'/properties/'+encodeURIComponent(oldProperty),302);
   if(u.pathname==='/' && u.searchParams.has('account')) return Response.redirect(u.origin+'/account',302);
   const legacyAction=u.pathname.match(/^\/properties\/([^/]+)\/(enquire|share)$/);
   if(legacyAction)return Response.redirect(u.origin+'/properties/'+legacyAction[1]+'?action='+legacyAction[2],302);
   const policy=POLICIES[u.pathname];
   const known=/^\/(?:account|properties(?:\/[^/]+)?|dashboard(?:\/(?:listing|account|settings|profile|suspend|accounts|properties|enquiries))?)?$/;
   if(!policy && !known.test(u.pathname)) return new Response('Page unavailable',{status:404});
   const catalog=u.pathname==='/'||u.pathname==='/properties';
   const [,section,encodedKey]=u.pathname.split('/');
   const key=section==='properties'&&encodedKey?decodeURIComponent(encodedKey):null;
   const data=await pageData(req,env,{catalog,key,dashboard:section==='dashboard',account:section==='account',view:encodedKey||'overview',params:u.searchParams});
   if(key&&!data.signedIn)return Response.redirect(u.origin+'/?signin_required=1',302);
   if(section==='account'&&data.me)return Response.redirect(u.origin+'/dashboard',302);
   if(section==='dashboard'&&!data.me)return Response.redirect(u.origin+'/account',302);
   if(!data.me?.id)delete data.me;
   const accountHref=data.me?'/dashboard':'/account';
   const accountLabel=data.me?'My Dashboard':data.signedIn?'My Account':'Login / Register';
   let html=catalog?HTML:HTML.replace(/<main id="landing">[\s\S]*?<\/main>/,'');
   if(!catalog&&!policy)html=html.replace('id="interior" hidden','id="interior" aria-busy="true"');
   if(policy)html=html.replace('<html lang="en">','<html lang="en" class="legal-document">').replace(/<title>.*?<\/title>/,'<title>'+policy.title+' | BhooRealty</title>').replace('<!-- policy -->','<main class="interior"><div class="wrap"><article class="policy-copy"><!-- home-icon --><h1>'+policy.title+'</h1><p>Effective 1 December 2026</p>'+policy.content+'</article></div></main>');
   if(u.pathname!=='/')html=html.replace('class="home-page"',u.pathname==='/properties'?'class="inner-page catalog"':'class="inner-page"');
   if(catalog){
     data.locations=[...data.locations,...data.listings.map(({city,area})=>({city,area}))];
     html=renderCatalog(html,data.listings,data.locations,data.settings,u.searchParams,u.pathname==='/');
     if(u.pathname==='/'){
       const published=data.listings.filter(listing=>listing.status==='published');
       const locations=new Set(published.filter(listing=>listing.city&&listing.area)
         .map(listing=>JSON.stringify([listing.city.trim().toLowerCase(),listing.area.trim().toLowerCase()])));
       const {n:registeredUsers}=await database(env).first("SELECT COUNT(*) AS n FROM accounts WHERE role IN ('user','client') AND id!='preview-catalog'");
       const numbers=new Intl.NumberFormat('en-IN');
       const statistics=[
         ['Registered Users',registeredUsers,'<circle cx="12" cy="7" r="3"/><path d="M6 21v-2a6 6 0 0 1 12 0v2M2 20v-2a4 4 0 0 1 3-4m17 6v-2a4 4 0 0 0-3-4"/><circle cx="4.5" cy="9" r="2"/><circle cx="19.5" cy="9" r="2"/>'],
         ['Listed Properties',published.length,'<path d="m3 10 9-7 9 7m-2-1v12H5V9m5 12v-7h4v7"/>'],
         ['Locations',locations.size,'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>']
       ];
       html=html.replace('<!-- theme-statistics -->','<div class="wrap"><dl class="theme-statistics" aria-label="BhooRealty statistics">'+
         statistics.map(([label,value,icon])=>'<div><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg><div><dt>'+label+'</dt><dd>'+numbers.format(value)+'</dd></div></div>').join('')+
         '</dl></div>');
     }
     if(u.pathname==='/'){
       const photoListing=data.listings.find(listing=>listing.status==='published'&&cover(listing));
       if(photoListing)html=html.replace(/<img[^>]* data-closing-photo>/,()=>'<img loading="lazy" decoding="async" src="'+esc(cover(photoListing))+'" alt="'+esc(photoListing.title)+'">');
     }
     delete data.listings;
     if(u.pathname==='/properties')html=html.replace(/<section class="(?:about|inspire|cta)"[^>]*>[\s\S]*?<\/section>/g,'')
       .replace(/<section class="hero">[\s\S]*?<\/section>/,'<section class="catalog-intro"><div class="wrap"><h1>Properties</h1></div></section>');
   }
   html=html.replace(/<nav class="navlinks">.*?<\/nav>/s,()=>'<nav class="navlinks" aria-label="Main navigation">'+
     data.settings.menus.map(({label,href})=>'<a href="'+esc(href)+'">'+esc(label)+'</a>').join('')+'</nav>');
   html=html.replace(/<!--copy:([a-z_]+)-->(.*?)<!--\/copy-->/gs,(_,key,markup)=>
     Object.hasOwn(data.settings.copy,key)?esc(data.settings.copy[key]):markup)
     .replace('<h1 id="hero-heading"><em>Bhoo</em><br>Realty</h1>',()=>data.settings.heading===defaults.heading?
       '<h1 id="hero-heading"><em>Bhoo</em><br>Realty</h1>':'<h1 id="hero-heading" class="custom-hero-heading">'+esc(data.settings.heading)+'</h1>')
     .replace('<p>Find, list and discover properties with trust and transparency.</p>',()=>data.settings.intro===defaults.intro?
       '<p>Find, list and discover properties with trust and transparency.</p>':'<p>'+esc(data.settings.intro)+'</p>')
     .replace('href="tel:+919014323131">+91 90143 23131',()=> 'href="tel:+'+esc(data.settings.contact)+'">'+
       (data.settings.contact===defaults.contact?'+91 90143 23131':'+'+esc(data.settings.contact)))
     .replaceAll('href="https://wa.me/919014323131"','href="https://wa.me/'+esc(data.settings.contact)+'"')
     .replaceAll('href="https://www.youtube.com/@bhoorealty"', 'href="'+esc(data.settings.youtube)+'"')
     .replaceAll('href="/landing-video"', 'href="'+esc(data.settings.landing_video||data.settings.youtube)+'"');
   if(section==='dashboard'&&encodedKey==='settings'&&data.me.role==='super_admin')data.copyDefaults=DEFAULT_COPY;
   const pageNavigation='<nav class="page-navigation" aria-label="Page history">'+
     '<button type="button" class="icon-action" data-history-step="back" aria-label="Back" title="Back" disabled><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"/></svg></button>'+
     '<button type="button" class="icon-action" data-history-step="forward" aria-label="Forward" title="Forward" disabled><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button>'+
     '<a class="icon-action" href="/"'+iconLabel('BhooRealty home')+'>'+actionIcon('home')+'</a></nav>';
   html=html.replaceAll('<!-- home-icon -->',()=>pageNavigation);
   if(u.pathname==='/properties')html=html.replace('<main id="landing">','<main id="landing"><div class="wrap catalog-navigation">'+pageNavigation+'</div>');
   if(!data.signedIn){
     const videoLinks=new Set([data.settings.youtube,data.settings.landing_video].filter(Boolean).map(esc));
     html=html.replace(/(<a\b[^>]*\bhref=")([^"]*)(")/gi,(markup,start,href,end)=>{
       const protectedLink=/^\/properties\/[^/?#]+/.test(href)||videoLinks.has(href);
       return protectedLink?start.replace(/^<a\b/i,'<a data-signin-required')+'/account'+end:markup;
     });
   }
   const payload=JSON.stringify(data).replaceAll('<','\\u003c');
   html=html.replace('<a href="/account" class="navcta" id="account">Login / Register</a>',
      '<a href="'+accountHref+'" class="navcta" id="account">'+accountLabel+'</a>')
     .replace('<!-- page-data -->',()=>'<script id="page-data" type="application/json">'+payload+'</script>');
   return new Response(html,{status:key&&!data.property?404:200,headers:{'cache-control':'private, no-store','content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff'}});

 }catch(e){
   if(!e.status) console.error(e.message);
   return json({error:e.status?e.message:'The request could not be saved. Try again.'},e.status??500);
 }
}};
