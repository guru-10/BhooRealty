const $=selector=>document.querySelector(selector);
const roleName={super_admin:'Super admin',admin:'Admin',employee:'Employee',user:'Buyer',client:'Client'};
const types=['Villa','Apartment','Open Plot'];
const interior=$('#interior');
const route=location.pathname.split('/').filter(Boolean);
const params=new URLSearchParams(location.search);
const content=$('#workspace-body');
const search=$('#propertySearch');
let home,dashboardData;

async function api(path,data){
 const response=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'content-type':data instanceof File?data.type:'application/json'},body:data instanceof File?data:JSON.stringify(data)});
 const result=await response.json();
 if(!response.ok) throw new Error(result.error||'Request failed.');
 return result;
}
function setExternalLinkTargets(root){
 for(const anchor of root.querySelectorAll('a[href]')){
   if(!URL.canParse(anchor.href))continue;
   const url=new URL(anchor.href);
   if(url.protocol!=='https:'&&url.protocol!=='http:')continue;
   if(url.origin!==location.origin){
     anchor.target='_blank';
     anchor.relList.add('noopener');
   }else if(anchor.target==='_blank'){
     anchor.removeAttribute('target');
   }
 }
}
function show(title,html){
 interior.hidden=false;
 interior.removeAttribute('aria-busy');
 if(route[0]==='dashboard')interior.classList.add('dashboard-page');
 if(route[0]==='dashboard'&&route[1])interior.classList.add('dashboard-form-page');
 document.title=title+' | BhooRealty';
 $('#workspace-title').textContent=title;
 $('#workspace-message').hidden=true;
 content.innerHTML=html;
 setExternalLinkTargets(content);
 observePageMotion(content);

}
function message(text){
 const node=$('#workspace-message');
 node.hidden=false;
 node.textContent=text;
 node.scrollIntoView({block:'nearest'});
}
const field=(label,name,value='',type='text',attrs='')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const select=(label,name,items,current)=>'<label>'+label+'<select name="'+name+'">'+options(items,current)+'</select></label>';
const checkbox=(label,name,checked)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'>'+label+'</label>';
const link=(label,href,css='textLink')=>'<a class="'+css+'" href="'+esc(href)+'">'+label+'</a>';
const idQuery=id=>id?'?id='+encodeURIComponent(id):'';
const primary=text=>'<button class="goldBtn" type="submit">'+text+'</button>';
const form=(type,body,label='Save changes')=>'<form class="portal-form" data-form="'+type+'">'+body+primary(label)+'</form>';
const panel=(title,body)=>'<section class="panel"><h3>'+title+'</h3>'+body+'</section>';
const rows=(items,render,empty)=>items.length?'<ul class="rows">'+items.map(a=>'<li>'+render(a)+'</li>').join('')+'</ul>':'<p>'+empty+'</p>';
const agreement='<p>By creating an account, you agree to the <a class="textLink" href="/terms-and-conditions">Terms and Conditions</a>. See how we use your data in the <a class="textLink" href="/privacy-policy">Privacy Policy</a>.</p>';
function updateAreas(){
 const input=$('#area'),city=$('#city').value;
 const areas=[...new Set(home.locations.filter(p=>p.area&&(!city||p.city===city)).map(p=>p.area))].sort();
 input.innerHTML='<option value="">Any area</option>'+options(areas,input.value);
}
const countryNames=new Intl.DisplayNames(['en'],{type:'region'});
const flag=region=>String.fromCodePoint(...[...region].map(letter=>127397+letter.charCodeAt(0)));
const phoneRegions=['IN',...Object.keys(CALLING_CODES).filter(region=>region!=='IN')
 .sort((a,b)=>countryNames.of(a).localeCompare(countryNames.of(b)))];
const phoneChoices=phoneRegions.map(region=>[region,flag(region)+' +'+CALLING_CODES[region]+' · '+countryNames.of(region)]);
function phoneFields(phone,storedRegion,regionName,numberName,label){
 const number=(phone||'').replace(/[^0-9]/g,'');
 const stored=Object.hasOwn(CALLING_CODES,storedRegion)?storedRegion:null;
 const region=stored||['IN','US','GB',...phoneRegions].find(key=>number.startsWith(CALLING_CODES[key]))||'IN';
 const code=CALLING_CODES[region];
 const local=number.startsWith(code)?number.slice(code.length):number;
 return '<div class="phone-fields">'+select('Country code',regionName,phoneChoices,region).replace('<select ','<select autocomplete="tel-country-code" ')+
   field(label,numberName,local,'tel','required inputmode="tel" autocomplete="tel-national" maxlength="24"')+'</div>';
}
function contactFields(a={}){
 return field('Full name','name',a.name,'text','required maxlength="100"')+
   phoneFields(a.phone,a.phone_region,'phone_region','phone','Mobile / WhatsApp number');
}
const optIn=(a={})=>!a.role||canOptIn(a.role)?checkbox('I agree to receive property updates via WhatsApp','opt_in',a.opt_in):'';

function account(){
 if(!home){show('Account','<p>Account services are currently unavailable.</p>');return;}
 if(home.me){location.replace('/dashboard');return;}
 if(!home.signedIn){
   show('Login or register','<p>Sign in to create a Buyer or Client profile, or open an existing staff account.</p><a class="goldBtn" target="_top" href="/signin-with-chatgpt?return_to=%2Faccount">Continue with ChatGPT</a>');
   return;
 }
 show('Create your BhooRealty account','<p>Sign-in email: '+esc(home.email)+'</p><p>Enter your mobile number to create your account. You’ll complete your profile next.</p>'+(home.needsOwner?'':form('register',contactFields()+select('Account type','role',[['user','Buyer'],['client','Client / Property owner']]) +optIn()+agreement,'Create account'))+(home.needsOwner?panel('Super admin setup',form('register',contactFields()+'<input type="hidden" name="role" value="super_admin">'+agreement,'Create owner profile')):''));
}
function promptSignIn(){
 const dialog=$('#signin-required-dialog');
 if(!dialog.open)dialog.showModal();
}
document.addEventListener('click',event=>{
 if(home?.signedIn||!event.target.closest('[data-signin-required]'))return;
 event.preventDefault();
 promptSignIn();
});
function openPropertyAction(action,id,title){
 if(!home?.signedIn){
   promptSignIn();
   return;
 }
 const dialog=$('#property-dialog'), body=$('#property-dialog-body'), status=$('#property-dialog-status');
 const address=location.origin+propertyUrl(id);
 const tell=text=>{status.textContent=text;status.hidden=!text;};
 tell('');
 $('#property-dialog-title').textContent=action==='share'?'Share':'Enquire on WhatsApp';
 if(action==='share'){
   const whatsapp='https://wa.me/?text='+encodeURIComponent(title+' '+address);
   const email='mailto:?subject='+encodeURIComponent(title)+'&body='+encodeURIComponent(address);
   body.innerHTML='<p>'+esc(title)+'</p><label>Property link <input id="share-url" readonly value="'+esc(address)+'"></label>'+
     '<div class="card-actions"><button type="button" class="icon-action" id="copy-link"'+iconLabel('Copy link')+'>'+actionIcon('copy')+'</button>'+
     '<a class="icon-action" href="'+esc(whatsapp)+'"'+iconLabel('Share via WhatsApp')+'>'+actionIcon('whatsapp')+'</a>'+
     '<a class="icon-action" href="'+esc(email)+'"'+iconLabel('Share by email')+'>'+actionIcon('email')+'</a>'+
     (typeof navigator.share==='function'?'<button class="icon-action" type="button" id="more-share"'+iconLabel('More sharing options')+'>'+actionIcon('more')+'</button>':'')+'</div>';
   $('#copy-link').onclick=async()=>{
     try{await navigator.clipboard.writeText(address);tell('Property link copied.');}
     catch{$('#share-url').select();tell('Copy the selected link.');}
   };
   const more=$('#more-share');
   if(more)more.onclick=async()=>{
     try{await navigator.share({title,url:address});}
     catch(error){if(error.name!=='AbortError')tell('Choose WhatsApp, Email, or Copy link to share.');}
   };
 }else{
   const record=home.me?.role==='user'&&home.me.profileComplete&&!home.me.suspended;
   const whatsapp=enquiryWhatsApp(home.settings.contact,title,address,record?home.me.name:'');
   body.innerHTML='<p>'+esc(title)+'</p><p>Tap Send in WhatsApp to deliver your message to BhooRealty.</p>'+
     '<div class="card-actions">'+link('Open WhatsApp',whatsapp,'goldBtn')+'</div>';
   if(record){
     const actionLink=body.querySelector('a');
     let saving=false;
     actionLink.onclick=async event=>{
       event.preventDefault();
       if(saving)return;
       saving=true;
       actionLink.setAttribute('aria-disabled','true');
       const tab=window.open('about:blank','_blank');
       if(tab)tab.opener=null;
       try{
         const result=await api('enquire',{id});
         actionLink.href=result.whatsapp;
         actionLink.onclick=null;
         if(tab&&!tab.closed)tab.location.replace(result.whatsapp);
         else tell('Enquiry saved. Select Open WhatsApp again to continue.');
       }catch(error){
         tab?.close();
         tell(error.message);
       }finally{
         actionLink.removeAttribute('aria-disabled');
         saving=false;
       }
     };
   }
 }
 setExternalLinkTargets(body);
 if(!dialog.open)dialog.showModal();
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-property-action]');
 if(button)openPropertyAction(button.dataset.propertyAction,button.dataset.propertyId,button.dataset.propertyTitle);
});
function propertyInventory(p){
 const units=unitsOf(p);
 if(!units.length)return '';
 const label=p.type==='Apartment'?'Flat':p.type==='Open Plot'?'Plot':'Unit';
 return '<section class="panel inventory"><h2>'+label+' availability</h2><div class="directory-scroll"><table class="account-directory">'+
   '<thead><tr><th scope="col">'+label+'</th><th scope="col">Price</th><th scope="col">Status</th></tr></thead><tbody>'+
   units.map(unit=>'<tr><th scope="row">'+esc(unit.label)+'</th><td>'+priceSummary(unitPrice(unit))+
     '</td><td><span class="dashboard-status '+(unit.sold?'is-pending':'is-live')+'">'+(unit.sold?'Sold out':'Available')+'</span></td></tr>').join('')+
   '</tbody></table></div></section>';
}
function propertyVideo(p,compact=false){
 if(!p.video||!URL.canParse(p.video))return '';
 const url=new URL(p.video);
 if(url.protocol!=='https:'&&url.protocol!=='http:')return '';
 const host=url.hostname.replace(/^(www\.|m\.)/,'');
 const path=url.pathname.split('/').filter(Boolean);
 let embed='';
 if(host==='youtu.be'||host==='youtube.com'||host==='youtube-nocookie.com'){
   const id=host==='youtu.be'?path[0]:path[0]==='watch'?url.searchParams.get('v'):
     ['shorts','embed','live'].includes(path[0])?path[1]:'';
   if(/^[\w-]{11}$/.test(id??''))embed='https://www.youtube-nocookie.com/embed/'+id;
 }else if(host==='vimeo.com'||host==='player.vimeo.com'){
   const id=path[path[0]==='video'?1:0];
   if(/^\d+$/.test(id??''))embed='https://player.vimeo.com/video/'+id;
 }
 const title=esc(p.title+' property video');
 const player=embed?'<iframe '+(compact?'loading="lazy" ':'')+'src="'+esc(embed)+'" title="'+title+'" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>':
   /\.(mp4|webm|ogv)$/i.test(url.pathname)?'<video src="'+esc(url.href)+'" aria-label="'+title+'" controls playsinline preload="'+(compact?'none':'metadata')+'"></video>':
   link('Watch property video',url.href,'goldBtn');
 return '<div class="property-video">'+player+'</div>'+
   (player.startsWith('<a ')?'':link('Open video in a new tab',url.href));
}
function detail(p){
 if(!p)throw new Error('Property unavailable.');
 const videos=propertyVideos(p).map((video,index)=>propertyVideo({...p,video,title:p.title+(index?' · Video '+(index+1):'')},index>0)).filter(Boolean);
 const video=videos[0];
 const image=cover(p);
 const photos=[...new Set([image,...pictures(p)].filter(Boolean))];
 const photoButton=(src,index,coverPhoto=false)=>'<button type="button" class="property-photo-trigger'+(coverPhoto?' property-cover':'')+'" data-photo-index="'+index+'" aria-label="Enlarge photo '+(index+1)+' of '+photos.length+'"><img '+(coverPhoto?'':'loading="lazy" ')+'src="'+esc(src)+'" alt="'+esc(p.title+(coverPhoto?' cover image':' photo '+(index+1)))+'"></button>';
 const viewer=photos.length?'<dialog class="property-photo-viewer" aria-label="Property photos"><div class="property-photo-toolbar"><strong>Property photos</strong><button type="button" data-close-photos aria-label="Close photos" autofocus>×</button></div><div class="property-photo-scroll" tabindex="0" role="region" aria-label="Scroll through property photos">'+photos.map((src,index)=>'<figure><img src="'+esc(src)+'" alt="'+esc(p.title+' photo '+(index+1))+'"><figcaption>'+(index+1)+' / '+photos.length+'</figcaption></figure>').join('')+'</div></dialog>':'';
 const firstThumbnail=video?0:1;
 const gallery=photos.length>firstThumbnail?'<div class="property-gallery">'+photos.slice(firstThumbnail)
   .map((src,index)=>photoButton(src,index+firstThumbnail)).join('')+'</div>':'';
 const lead=video||(photos.length?photoButton(photos[0],0,true):'');
 const sidebar=(videos.length>1?'<section class="property-media-group"><h2>More videos</h2><div class="property-video-list">'+videos.slice(1).map(markup=>'<div>'+markup+'</div>').join('')+'</div></section>':'')+
   (gallery?'<section class="property-media-group"><h2>Photos</h2>'+gallery+'</section>':'');
 const locationLabel=[p.area,p.city].filter(Boolean).join(', ');
 const pin=propertyMedia(p).map?.pin;
 const mapQuery=encodeURIComponent(pin||locationLabel);
 const map=mapQuery?'<section class="property-location-map"><div class="property-location-map-heading"><div><h2>Location map</h2><p>'+esc(locationLabel)+(pin?'':' · Area preview')+'</p></div>'+
   link('Open in Google Maps','https://www.google.com/maps/search/?api=1&query='+mapQuery)+'</div>'+
   '<iframe title="'+esc((pin?'Property pin':'Area map')+' for '+(locationLabel||p.title))+'" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="https://www.google.com/maps?q='+esc(mapQuery)+'&amp;output=embed"></iframe></section>':'';
 const actions=(canEnquire(p)?propertyAction('Enquire','enquire',p,'goldBtn'):'')+
   propertyAction('Share property','share',p)+
   (p.status==='published'&&canOptIn(home.me?.role)&&!home.me.suspended?
     (completedProfile(home.me)?savedForm(p.id,home.saved):link('Complete profile to save','/dashboard/profile')):'');
 const description=p.description?.trim();
 const about=description?'<section class="property-detail-about"><h2>About this property</h2><p class="property-description">'+esc(description)+'</p></section>':'';
 const mainColumn=(lead?'<div class="property-media-lead">'+lead+'</div>':'')+map+about+propertyInventory(p)+reraDetails(p);
 const media='<div class="property-media'+(sidebar?' has-gallery':'')+'"><div class="property-detail-main">'+mainColumn+'</div>'+
   (sidebar?'<aside class="property-media-sidebar" aria-label="Property media">'+sidebar+'</aside>':'')+'</div>';
 interior.classList.add('property-detail-page');
 show(p.title,
   '<section class="property-detail-intro" aria-labelledby="workspace-title"><div class="property-detail-identity">'+
   (p.type?'<span class="property-detail-type">'+esc(p.type)+'</span>':'')+
   '<div class="property-detail-title"></div>'+
   (locationLabel?'<p class="property-detail-location">'+esc(locationLabel)+'</p>':'')+
   '</div><div class="property-detail-offer"><div class="property-price">'+priceSummary(p)+'</div>'+
   '<div class="card-actions">'+actions+'</div></div></section>'+
   media+viewer);
 const titleNode=$('#workspace-title');
 const pageHeading=titleNode.parentElement;
 content.querySelector('.property-detail-title').append(titleNode);
 pageHeading.insertAdjacentHTML('beforeend',link('All properties','/properties','property-detail-back'));
 if(!photos.length)return;
 const dialog=content.querySelector('.property-photo-viewer');
 const scroll=dialog.querySelector('.property-photo-scroll');
 const figures=scroll.querySelectorAll('figure');
 const close=dialog.querySelector('[data-close-photos]');
 let trigger;
 close.onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>trigger?.focus({preventScroll:true}));
 for(const button of content.querySelectorAll('[data-photo-index]')){
   button.onclick=()=>{
     trigger=button;
     dialog.showModal();
     scroll.scrollTop=figures[Number(button.dataset.photoIndex)].offsetTop;
   };
 }
}
const profileQuestions={
 user:'What kind of property are you looking for?',
 client:'What types of properties do you plan to list?',
 employee:'Which areas do you cover for BhooRealty?',
 admin:'What are your responsibilities at BhooRealty?',
 super_admin:'What is your role in the BhooRealty business?'
};
const completedProfile=a=>a.profileComplete;
function profile(a){
 return form('profile',contactFields(a)+'<p>Sign-in email: '+esc(a.email)+'</p>'+
 field('City','city',a.city,'text','required maxlength="100"')+
 '<label>'+profileQuestions[a.role]+'<textarea name="profile_answer" required maxlength="500" rows="3">'+esc(a.profile_answer)+'</textarea></label>'+
 optIn(a),completedProfile(a)?'Save profile':'Complete profile');
}
const websiteSettingsPath='/dashboard/settings';
const editableCopy=()=>Object.keys(home.copyDefaults).filter(key=>!/^(filter|menu)_/.test(key));
const editorButton=(label,id,text)=>'<button type="button" id="'+id+'" class="dashboard-row-link" aria-label="'+label+'">'+text+'</button>';
let websiteDraft;
function setupWebsiteSettings(){
 const f=content.querySelector('[data-form="settings"]');
 const menus=home.settings.menus.map(item=>({...item}));
 const budgets=[...home.settings.budgets];
 const copy=Object.fromEntries(editableCopy().map(key=>[key,home.settings.copy[key]??home.copyDefaults[key]]));
 const menuPicker=f.elements.menu_item, label=f.elements.menu_label, href=f.elements.menu_href;
 const budgetPicker=f.elements.budget_item, amount=f.elements.budget_value;
 let menuIndex=0,budgetIndex=0;
 function drawMenus(){
   menuPicker.innerHTML=options(menus.map((item,index)=>[String(index),item.label||'New menu link']),String(menuIndex));
   label.value=menus[menuIndex].label;
   href.value=menus[menuIndex].href;
   f.querySelector('#menu-add').disabled=menus.length>=12;
   f.querySelector('#menu-remove').disabled=menus.length===1;
 }
 function drawBudgets(){
   budgetPicker.innerHTML=budgets.length?options(budgets.map((value,index)=>[String(index),value?money(value):'New amount']),String(budgetIndex)):'<option>No budget options</option>';
   amount.disabled=!budgets.length;
   amount.value=budgets[budgetIndex]??'';
   f.querySelector('#budget-add').disabled=budgets.length>=30;
   f.querySelector('#budget-remove').disabled=!budgets.length;
 }
 menuPicker.onchange=()=>{menuIndex=Number(menuPicker.value);drawMenus();};
 label.oninput=()=>{menus[menuIndex].label=label.value;menuPicker.options[menuIndex].textContent=label.value||'New menu link';};
 href.oninput=()=>{menus[menuIndex].href=href.value;};
 f.querySelector('#menu-add').onclick=()=>{menus.push({label:'',href:''});menuIndex=menus.length-1;drawMenus();label.focus();};
 f.querySelector('#menu-remove').onclick=()=>{menus.splice(menuIndex,1);menuIndex=Math.max(0,menuIndex-1);drawMenus();};
 budgetPicker.onchange=()=>{budgetIndex=Number(budgetPicker.value);drawBudgets();};
 amount.oninput=()=>{budgets[budgetIndex]=Number(amount.value);budgetPicker.options[budgetIndex].textContent=amount.value?money(amount.value):'New amount';};
 f.querySelector('#budget-add').onclick=()=>{budgets.push(0);budgetIndex=budgets.length-1;drawBudgets();amount.focus();};
 f.querySelector('#budget-remove').onclick=()=>{budgets.splice(budgetIndex,1);budgetIndex=Math.max(0,budgetIndex-1);drawBudgets();};
 const copyPicker=f.elements.copy_item, copyText=f.elements.copy_value;
 copyPicker.onchange=()=>{copyText.value=copy[copyPicker.value];};
 copyText.oninput=()=>{copy[copyPicker.value]=copyText.value;};
 copyPicker.onchange();
 drawMenus();
 drawBudgets();
 websiteDraft={menus,budgets,copy};
}
function websiteSettings(d){
 const s=home.settings;
 const locations=[...new Set([...home.locations,...d.listings].map(location=>location.city+(location.area?' · '+location.area:'')))].sort();
 const approved=(d.featuredChoices||[]).map(p=>[p.id,p.title+' · '+p.city]);
 const featuredFields=[1,2,3].map((slot,index)=>select('Featured property '+slot,'featured_'+slot,
   [['','None'],...approved],s.featured[index]||'')).join('');
 const contentForm=form('settings',
   '<fieldset class="settings-editor"><legend>Homepage properties</legend><p>Choose up to three approved properties. Leave all slots empty to show the latest three.</p>'+featuredFields+'</fieldset>'+
   field('Landing-page heading','heading',s.heading,'text','required maxlength="100"')+
   field('Landing-page introduction','intro',s.intro,'text','required maxlength="280"')+
   field('Landing-page video link','landing_video',s.landing_video,'url','placeholder="https://" maxlength="2000"')+
   field('YouTube channel','youtube',s.youtube,'url','required')+
   phoneFields(s.contact,s.contact_region,'contact_region','contact_number','Business WhatsApp number')+
   '<fieldset class="settings-editor"><legend>Budget options</legend><div class="settings-picker">'+select('Budget','budget_item',[])+
   editorButton('Add budget','budget-add','+')+editorButton('Remove selected budget','budget-remove','Remove')+'</div>'+
   field('Amount (₹)','budget_value','','number','required min="1" step="1"')+'</fieldset>'+
   '<fieldset class="settings-editor"><legend>Navigation menu</legend><div class="settings-picker">'+select('Menu link','menu_item',[])+
   editorButton('Add menu link','menu-add','+')+editorButton('Remove selected menu link','menu-remove','Remove')+'</div>'+
   '<div class="settings-pair">'+field('Label','menu_label','','text','required maxlength="60"')+
   field('Destination','menu_href','','text','required maxlength="1200" placeholder="/properties or https://"')+'</div></fieldset>'+
   '<fieldset class="settings-editor"><legend>Page text</legend>'+
   select('Text to edit','copy_item',editableCopy().map(key=>[key,key.replaceAll('_',' ')]))+
   '<label>Text<textarea name="copy_value" rows="3" maxlength="1200"></textarea></label></fieldset>',
   'Save website settings');
 return '<nav class="card-actions" aria-label="Website settings">'+link('Content and budgets','#website-content')+
   link('Cities and areas','#website-locations')+link('Properties','#website-properties')+'</nav>'+
   '<section class="panel" id="website-content"><h2>Content and budgets</h2>'+contentForm+'</section>'+
   '<section class="panel" id="website-locations"><h2>Cities and areas</h2>'+
   form('website-location',field('City','city','','text','required maxlength="100"')+field('Area (optional)','area','','text','maxlength="100"'),'Add location')+
   rows(locations,name=>esc(name),'No locations yet.')+'</section>'+
   '<section class="panel" id="website-properties"><h2>Properties</h2>'+link('Add property',websiteSettingsPath+'?edit=new','goldBtn')+
   '<p>'+link('Browse and edit properties','/dashboard/properties','dashboard-row-link')+'</p></section>';
}
function accountForm(roles,a){
 return form(a?'account-update':'account',contactFields(a)+(a?'<input type="hidden" name="id" value="'+esc(a.id)+'">':field('ChatGPT sign-in email','email','','email','required')+select('Account type','role',roles.map(r=>[r,roleName[r]])))+
 (a?.role==='admin'?checkbox('Admin access enabled','admin_enabled',a.admin_enabled):'')+
 (!a||a.role==='employee'?field('Employee target','target',a?.target??0,'number','min="0"')+field('Employee information','employee_info',a?.employee_info):''),a?'Save account':'Create account');
}
function dashboardSection(id,title,action,body){
 return {id,title,html:'<section class="dashboard-section" id="dashboard-'+id+'"><div class="dashboard-section-head"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>'};
}
function dashboardRow(title,metadata,status,action){
 const tone=status==='Active'?' is-live':['pending','suspended','sold out'].includes(status.toLowerCase())?' is-pending':'';
 return '<div class="dashboard-row"><div class="dashboard-row-text"><strong>'+esc(title)+'</strong><span>'+esc(metadata)+'</span></div><div class="dashboard-row-actions"><span class="dashboard-status'+tone+'">'+esc(status)+'</span>'+action+'</div></div>';
}
const listingStatus=p=>({published:'Active',completed:'Sold out',pending:'Pending review',rejected:'Rejected'})[p.status]||p.status;
function savedForm(id,saved){
 return '<form class="inline-form" data-form="saved-property"><input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="saved" value="'+!saved+'"><button class="dashboard-row-link" type="submit">'+(saved?'Remove saved':'Save property')+'</button></form>';
}
function profileSummary(a){
 const details=[['Name',a.name],['Sign-in email',a.email],['Mobile / WhatsApp',a.phone?'+'+a.phone:''],['City',a.city],
   [profileQuestions[a.role]||'Profile details',a.profile_answer]];
 return '<dl class="profile-summary">'+details.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value||'—')+'</dd></div>').join('')+'</dl>';
}
function chart(title,values){
 const max=Math.max(1,...values.map(([,value])=>value));
 return '<section class="dashboard-section analytics-chart"><h2>'+title+'</h2>'+values.map(([label,value])=>
   '<div class="chart-row"><span>'+esc(label)+'</span><strong>'+value+'</strong><div class="chart-track"><div style="width:'+Math.round(value/max*100)+'%"></div></div></div>').join('')+'</section>';
}
function directory(accounts,action,label){
 if(!accounts.length)return '<p>No '+label.toLowerCase()+' yet.</p>';
 const headers=['Name','Role','Contact','City','Profile answer','Status','Action'];
 return '<div class="directory-scroll" tabindex="0" role="region" aria-label="'+label+'"><table class="account-directory"><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
   accounts.map(a=>'<tr><th scope="row">'+esc(a.name)+'</th><td>'+esc(roleName[a.role])+'</td><td>'+esc(a.email)+'<br>'+esc(a.phone?'+'+a.phone:'')+'</td><td>'+esc(a.city||'—')+'</td><td>'+esc(a.profile_answer||'—')+'</td><td>'+ (a.suspended?'Suspended':a.city&&a.profile_answer?'Profile complete':'Profile pending')+'</td><td>'+action(a)+'</td></tr>').join('')+'</tbody></table></div>';
}
const numberLabel=new Intl.NumberFormat('en-IN');
function dashboardLayout(title,a,nav,body){
 const heading=interior.querySelector('.page-heading');
 interior.classList.add('dashboard-page','dashboard-workspace');
 show(title,'<div class="dashboard-layout"><aside class="dashboard-sidebar">'+
   '<a class="dashboard-brand" href="/"><img src="'+esc($('.brand-logo').src)+'" alt="" width="42" height="42"><strong>BhooRealty</strong></a>'+
   (a.role==='super_admin'?'<a class="dashboard-review-alert" href="/dashboard/properties#dashboard-pending-review" aria-label="Pending property reviews: '+home.dashboardData.pendingReviewCount+'">'+
     '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>'+
     '<span>Review alerts</span><strong>'+home.dashboardData.pendingReviewCount+'</strong></a>':'')+
   '<nav aria-label="Dashboard">'+nav+'</nav><a class="dashboard-signout" target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out</a>'+
   '</aside><div class="dashboard-main"><div class="dashboard-topbar">'+
   '<a class="dashboard-identity" href="/dashboard/profile"><span class="dashboard-avatar" aria-hidden="true">'+esc(a.name.trim().slice(0,1).toUpperCase())+'</span>'+
   '<div><strong>'+esc(a.name)+'</strong><span>'+esc(roleName[a.role])+'</span></div></a></div>'+
   (!completedProfile(a)?'<div class="panel"><p>Complete your profile to use all account features.</p>'+
     link('Complete profile','/dashboard/profile','goldBtn')+'</div>':'')+body+'</div></div>');
 content.querySelector('.dashboard-topbar').prepend(heading);
}
function dashboardMetrics(metrics){
 return '<div class="dashboard-metrics">'+metrics.map(([label,value,href])=>
   '<a class="dashboard-metric" href="'+esc(href)+'"><span>'+esc(label)+'</span><strong>'+numberLabel.format(value)+'</strong><span class="metric-arrow" aria-hidden="true">↗</span></a>').join('')+'</div>';
}
function pagination(data,pageKey='page',anchor=''){
 if(!data.total)return '';
 const href=page=>{
   const query=new URLSearchParams(params);
   query.set(pageKey,page);
   return location.pathname+'?'+query.toString()+anchor;
 };
 return '<nav class="dashboard-pagination" aria-label="Results pages"><span>'+
   numberLabel.format((data.page-1)*data.size+1)+'–'+numberLabel.format(Math.min(data.page*data.size,data.total))+' of '+numberLabel.format(data.total)+
   '</span><div>'+(data.page>1?link('Previous',href(data.page-1),'dashboard-row-link'):'')+
   '<span>Page '+numberLabel.format(data.page)+' of '+numberLabel.format(data.pages)+'</span>'+
   (data.page<data.pages?link('Next',href(data.page+1),'dashboard-row-link'):'')+'</div></nav>';
}
function managementDashboard(a,d,view){
 const owner=a.role==='super_admin';
 const tabs=[['Overview','/dashboard'],['Accounts','/dashboard/accounts'],['Properties','/dashboard/properties'],['Enquiries','/dashboard/enquiries']];
 if(owner)tabs.push(['Website settings',websiteSettingsPath]);
 tabs.push(['My profile','/dashboard/profile']);
 const nav=tabs.map(([label,path])=>{
   const active=path===location.pathname;
   return '<a class="dashboard-nav-link'+(active?' is-current':'')+'" href="'+path+'"'+(active?' aria-current="page"':'')+'>'+label+'</a>';
 }).join('');
 let title,body;
 if(!view){
   const totals=d.summary;
   const buyers=totals.accounts.user||0, clients=totals.accounts.client||0;
   const listingTotals=totals.listings;
   const staff=Object.values(totals.accounts).reduce((sum,n)=>sum+n,0)-buyers-clients;
   title='Overview';
   body=dashboardMetrics([
     ['Buyers',buyers,'/dashboard/accounts?role=user'],['Clients',clients,'/dashboard/accounts?role=client'],
     ['Active properties',listingTotals.published||0,'/dashboard/properties'],['Enquiries',totals.enquiries,'/dashboard/enquiries']
   ])+'<div class="dashboard-overview-grid"><div class="analytics-grid">'+chart('Account overview',[['Buyers',buyers],['Clients',clients],['Staff',staff]])+
   chart('Property status',[['Active',listingTotals.published||0],['Sold out',listingTotals.completed||0],['Pending review',listingTotals.pending||0],['Draft or archived',(listingTotals.draft||0)+(listingTotals.archived||0)]])+'</div>'+
     '<section class="dashboard-property-feature"><img src="'+esc($('#heroImage')?.src||'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=80')+'" alt="" loading="lazy">'+
     '<div><h2>Property portfolio</h2>'+link('Manage properties','/dashboard/properties','goldBtn')+'</div></section></div>';
 }else if(view==='accounts'){
   title='Accounts';
   const page=d.directory;
   const action=b=>owner&&b.role!=='super_admin'&&!b.suspended?link('Suspend','/dashboard/suspend'+idQuery(b.id),'dashboard-row-link'):
     !owner&&!['super_admin','admin'].includes(b.role)?link('Edit','/dashboard/account'+idQuery(b.id),'dashboard-row-link'):'';
   const filters='<form action="/dashboard/accounts" method="get" class="directory-filters">'+
     field('Search accounts','q',params.get('q')||'','search','maxlength="100" placeholder="Name, email, phone or city"')+
     select('Account type','role',[['','All accounts'],['user','Buyers'],['client','Clients'],['staff','Staff']],params.get('role'))+
     '<button class="goldBtn">Search</button>'+link('Clear','/dashboard/accounts','dashboard-row-link')+'</form>';
   body=dashboardSection('directory','Account directory',link('Create account','/dashboard/account','goldBtn'),
     filters+directory(page.items,action,'Matching accounts')+pagination(page)).html;
 }else if(view==='properties'){
   title='Properties';
   const page=d.properties;
   const editor=owner?websiteSettingsPath+'?edit=':'/dashboard/listing?id=';
   const remove=p=>owner?'<form data-form="delete-listing" data-property-title="'+esc(p.title)+'"><input type="hidden" name="id" value="'+esc(p.id)+'">'+
     '<button class="dashboard-row-link listing-delete" type="submit">Delete</button></form>':'';
   body=dashboardSection('properties','Property directory',link('Add property',owner?websiteSettingsPath+'?edit=new':'/dashboard/listing','goldBtn'),
     rows(page.items,p=>dashboardRow(p.title,p.area+', '+p.city+' · '+priceLabel(p),listingStatus(p),
       link('Edit',editor+encodeURIComponent(p.id),'dashboard-row-link')+remove(p)),'No properties yet.')+pagination(page)).html;
   if(owner){
     const pending=d.pendingProperties;
     const reviewRows=rows(pending.items,p=>{
       const actions='<form data-form="review-listing" class="card-actions"><input type="hidden" name="id" value="'+esc(p.id)+'">'+
         '<button type="submit" name="decision" value="approve" class="goldBtn">Approve</button>'+
         '<button type="submit" name="decision" value="reject" class="plain textLink">Reject</button></form>';
       return dashboardRow(p.title,p.area+', '+p.city+' · '+priceLabel(p),'Pending review',
         link('View submission',editor+encodeURIComponent(p.id),'dashboard-row-link')+actions+remove(p));
     },'No properties are pending review.');
     body=dashboardSection('pending-review','Pending review','',
       reviewRows+pagination(pending,'review_page','#dashboard-pending-review')).html+body;
   }
 }else if(view==='enquiries'){
   title='Enquiries';
   const page=d.activity;
   body=dashboardSection('enquiries','Enquiry history','',
     rows(page.items,e=>dashboardRow(e.title,e.buyer_name+' · '+e.created_at,'Recorded',''),'No enquiries yet.')+pagination(page)).html;
 }
 dashboardLayout(title,a,nav,body);
}
function dashboard(){
 if(!home.me){location.replace('/account');return;}
 const a=home.me;
 if(a.suspended)return show('Account suspended','<p>Contact BhooRealty if you need help with your account.</p><p><a class="textLink" target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out</a></p>');
 const d=dashboardData=home.dashboardData;
 const owner=a.role==='super_admin', manager=owner||(a.role==='admin'&&a.admin_enabled), employee=a.role==='employee';
 const canEditListings=!owner&&(manager||employee||a.role==='client');
 const showListings=owner||canEditListings;
 const subpage=route[1], id=params.get('id');
 const identifier='<input type="hidden" name="id" value="'+esc(id)+'">';
 if(manager&&(!subpage||['accounts','properties','enquiries'].includes(subpage)))return managementDashboard(a,d,subpage);
 if(subpage){
   if(subpage==='listing'&&canEditListings)return listingForm(id);
   if(subpage==='profile'){
     const path='/dashboard/profile';
     if(!completedProfile(a))return show('Complete your profile',profile(a));
     if(params.get('edit')==='1')return show('Edit profile',link('Cancel',path)+profile(a));
     return show('My profile',dashboardSection('profile','My details',link('Edit profile',path+'?edit=1','goldBtn'),profileSummary(a)).html);
   }
   if(subpage==='settings'&&owner){
     const edit=params.get('edit');
     if(edit)return listingForm(edit==='new'?null:edit,true);
     show('Website settings',websiteSettings(d));
     setupWebsiteSettings();
     return;
   }
   if(subpage==='suspend'&&owner){
     const account=d.accounts.find(x=>x.id===id&&x.role!=='super_admin'&&!x.suspended);
     if(!account)throw new Error('Account unavailable.');
     return show('Suspend account','<p>Suspend '+esc(account.name)+'? This account will lose access to its dashboard and account actions.</p>'+form('suspend-account',identifier,'Suspend account'));
   }
   if(subpage==='account'&&(manager||employee)){
     const record=id?d.accounts.find(x=>x.id===id):null;
     if(id&&(!record||!manager||owner||['super_admin','admin'].includes(record.role)))throw new Error('Account unavailable.');
     return show(record?'Edit '+roleName[record.role]:'Create account',accountForm(owner?['admin','employee','client']:manager?['employee','client']:['client'],record));
   }
   throw new Error('Dashboard page unavailable.');
 }
 const personal=canOptIn(a.role);
 const completed=d.listings.filter(p=>p.status==='completed').length;
 const metrics=[];
 if(showListings)metrics.push(['Properties',d.listings.length,'#dashboard-properties'],[employee?'Sold out':'Active',employee?completed:d.listings.filter(p=>p.status==='published').length,'#dashboard-properties']);
 if(employee)metrics.push(['Property target',a.target,'#dashboard-properties'],['Clients',d.accounts.length,'#dashboard-accounts']);
 if(personal)metrics.unshift(['Saved properties',d.saved.length,'#dashboard-saved']);
 if(a.role==='user')metrics.push(['Enquiries',d.enquiries.length,'#dashboard-enquiries']);
 const sections=[];
 if(personal){
   sections.push(dashboardSection('profile','My details',link('Edit profile','/dashboard/profile?edit=1','dashboard-row-link'),profileSummary(a)));
   sections.push(dashboardSection('saved','Saved properties',link('Browse properties','/properties','dashboard-row-link'),
     rows(d.saved,p=>dashboardRow(p.title,p.area+', '+p.city+' · '+priceLabel(p),listingStatus(p),
       (p.status==='published'?link('View','/properties/'+encodeURIComponent(p.id),'dashboard-row-link'):'')+savedForm(p.id,true)), 'No saved properties yet. Save a listing from its property page.')));
 }
 if(showListings)sections.push(dashboardSection('properties',a.role==='client'?'My listed properties':'Properties',canEditListings?link('Add property','/dashboard/listing','goldBtn'):'',
   rows(d.listings,p=>dashboardRow(p.title,p.area+', '+p.city+' · '+priceLabel(p),listingStatus(p),
     link(owner?'Website settings':'Edit',owner?websiteSettingsPath+'#website-properties':'/dashboard/listing'+idQuery(p.id),'dashboard-row-link')), 'No properties yet.')));
 if(employee)sections.push(dashboardSection('accounts','My clients',link('Create account','/dashboard/account','goldBtn'),
   rows(d.accounts,b=>{
     const count=b.role==='employee'?d.listings.filter(p=>p.status==='completed'&&(p.owner===b.id||d.accounts.some(c=>c.id===p.owner&&c.assigned_to===b.id))).length:0;
     const info=b.email+(b.role==='employee'?' · '+count+' completed / '+b.target+' target':'');
     return dashboardRow(b.name,info,b.suspended?'Suspended':roleName[b.role],'');
   },'No accounts yet.')));
 if(personal)sections.push(dashboardSection('enquiries','Enquiries',a.role==='user'?link('Browse properties','/properties','goldBtn'):'',
   rows(d.enquiries,e=>dashboardRow(e.title,[manager?e.buyer_name:'',e.created_at].filter(Boolean).join(' · '),'Recorded', ''),'No enquiries yet.')));
 const shortcuts=sections.map(s=>link(s.title,'#dashboard-'+s.id,'dashboard-nav-link'));
 shortcuts.push(link('My profile','/dashboard/profile','dashboard-nav-link'));
 dashboardLayout(personal?'My '+(a.role==='user'?'buyer':'client')+' dashboard':roleName[a.role]+' dashboard',a,shortcuts.join(''),
   (metrics.length?dashboardMetrics(metrics):'')+(employee&&a.employee_info?'<p class="dashboard-note">'+esc(a.employee_info)+'</p>':'')+
   sections.map(section=>section.html).join(''));

}
function inventoryFields(unit={}){
 return '<fieldset class="settings-editor unit-editor"><legend>Flat or plot</legend>'+
   field('Unit label','unit_label',unit.label,'text','required maxlength="80" placeholder="e.g. Flat 101"')+
   select('Pricing mode','unit_mode',pricingModes,unit.mode||'total')+
   field('Price (₹)','unit_price',unit.price,'number','required min="1" step="1"')+
   field('Area (sq ft)','unit_area',unit.area_sqft,'number','min="0.01" step="0.01"')+
   select('Availability','unit_status',[['available','Available'],['sold','Sold out']],unit.sold?'sold':'available')+
   '<button type="button" class="plain textLink" data-remove-unit>Remove unit</button></fieldset>';
}
const listingPhotos=new WeakMap();
function setupListingPhotos(editor){
 const picker=editor.elements.files, coverPicker=editor.elements.cover_file;
 const list=editor.querySelector('[data-photo-queue]');
 const status=editor.querySelector('[data-photo-status]');
 const files=[], uploaded=new Map();
 let busy=false;
 function render(message=''){
   const selected=files.length+Number(Boolean(coverPicker.files[0]));
   const alreadyUploaded=[...files,coverPicker.files[0]].filter(file=>uploaded.has(file)).length;
   status.textContent=selected+' selected · '+alreadyUploaded+' of '+selected+' uploaded'+(message?' · '+message:'');
   picker.disabled=coverPicker.disabled=busy;
   list.innerHTML=files.map((file,index)=>'<li><span>'+esc(file.name)+'</span><button type="button" class="plain textLink" data-remove-photo="'+index+'"'+
     (busy?' disabled':'')+' aria-label="'+esc('Remove '+file.name)+'">Remove</button></li>').join('');
 }
 picker.addEventListener('change',()=>{
   let skipped=false;
   for(const file of picker.files){
     if(files.some(saved=>saved.name===file.name&&saved.size===file.size&&saved.lastModified===file.lastModified))continue;
     if(!file.size||file.size>2000000||files.length>=8){skipped=true;continue;}
     files.push(file);
   }
   picker.value='';
   render(skipped?'Choose up to eight photos, each 2 MB or smaller.':'');
 });
 coverPicker.addEventListener('change',()=>render());
 list.addEventListener('click',event=>{
   const button=event.target.closest('[data-remove-photo]');
   if(!button||busy)return;
   files.splice(Number(button.dataset.removePhoto),1);
   render();
   picker.focus();
 });
 listingPhotos.set(editor,{files,uploaded,render,setBusy(value){busy=value;render();}});
 render();
}
function listingVideoField(value=''){
 return '<div class="listing-video-row">'+field('Video link','video_url',value,'url','maxlength="2000" placeholder="https://"')+
   '<button type="button" class="plain textLink" data-remove-video>Remove video</button></div>';
}
function setupListingVideos(editor){
 const rows=editor.querySelector('[data-listing-videos]');
 const add=editor.querySelector('[data-add-video]');
 function sync(){
   [...rows.children].forEach((row,index)=>{
     row.querySelector('label').firstChild.textContent=index?'Video link '+(index+1):'Main video link';
     row.querySelector('button').hidden=rows.children.length===1;
   });
   add.disabled=rows.children.length>=8;
 }
 add.onclick=()=>{
   rows.insertAdjacentHTML('beforeend',listingVideoField());
   sync();
   rows.lastElementChild.querySelector('input').focus();
 };
 rows.onclick=event=>{
   const remove=event.target.closest('[data-remove-video]');
   if(!remove)return;
   remove.closest('.listing-video-row').remove();
   sync();
   add.focus();
 };
 sync();
}
function listingForm(id,website=false){
 const a=home.me,p=dashboardData.listings.find(x=>x.id===id)||{};
 if(id&&!p.id)throw new Error('Property unavailable.');
 const manager=a.role==='super_admin'||(a.role==='admin'&&a.admin_enabled);
 const canPublish=manager&&(website||p.owner_role!=='client');
 const accounts=dashboardData.accounts.filter(x=>x.role==='client').map(x=>[x.id,x.name]);
 show(p.id?'Edit property':'Add property',(website?link('Back to website settings',websiteSettingsPath+'#website-properties'):'')+
 (!canPublish?'<p>Submitted properties stay private until the Super Admin approves them.</p>':manager&&['pending','rejected'].includes(p.status)?'<p>'+esc(listingStatus(p))+' · '+link('Back to property reviews','/dashboard/properties#dashboard-pending-review')+'</p>':!p.id&&manager&&!website?'<p>Listings added for a client require Super Admin approval.</p>':'')+
 form(website?'website-listing':'save-listing',(p.id?'<input type="hidden" name="id" value="'+esc(p.id)+'">':'')+
 (!p.id&&manager?field('Client email (optional)','owner_email','','email','placeholder="Leave blank for my account"'):!p.id&&accounts.length?select('Listed for','owner',[[a.id,'My account'],...accounts]):'')+
 field('Property title','title',p.title,'text','required maxlength="140"')+
 field('City','city',p.city??'Tirupati','text','required')+field('Area','area',p.area,'text','required')+
 field('Google Maps pin link','map_link',propertyMedia(p).map?.link,'url','maxlength="4000" placeholder="https://maps.app.goo.gl/…" aria-describedby="property-map-help"')+
 '<p id="property-map-help">Drop a pin on the property in Google Maps, then choose Share and paste the copied link.</p>'+
 '<fieldset class="settings-editor"><legend>RERA registration</legend><p>Enter the registered project details when applicable.</p>'+
 field('RERA registration number','rera_number',propertyMedia(p).rera?.number,'text','maxlength="100"')+
 field('RERA authority website','rera_url',propertyMedia(p).rera?.website,'url','maxlength="2000"')+'</fieldset>'+
 select('Property type','type',types,p.type)+
 '<fieldset class="settings-editor" data-base-price><legend>Property pricing</legend>'+
 select('Pricing mode','price_unit',pricingModes,pricingMode(p))+
 field('Asking price (₹)','price',p.price,'number','min="1" required')+
 field('Property area (sq ft, optional)','area_sqft',p.area_sqft,'number','min="0.01" step="0.01" placeholder="e.g. 1,200"')+'</fieldset>'+
 '<section class="panel"><h3>Flats or plots</h3><p>Add units if this is a multi-unit property. The listing uses the lowest available unit price.</p>'+
 '<div class="units-editor">'+unitsOf(p).map(inventoryFields).join('')+'</div>'+
 '<button type="button" class="plain textLink" data-add-unit>+ Add flat or plot</button></section>'+
 '<label>Description<textarea name="description" required maxlength="4000" rows="4">'+esc(p.description)+'</textarea></label>'+
 (cover(p)?'<img class="editor-cover" src="'+esc(cover(p))+'" alt="Current cover image">':'')+
 field('Cover image link','cover',p.cover,'url','placeholder="https://"')+
 '<label>Upload cover image<input type="file" name="cover_file" accept="image/jpeg,image/png,image/webp,image/avif"></label>'+
 '<p>Upload at least four distinct photos, up to 2 MB each. A separate cover counts as one photo.</p>'+
 '<label>Image links (one HTTPS URL per line)<textarea name="pictures" rows="3">'+esc(pictures(p).join('\n'))+'</textarea></label>'+
 '<label>Upload photos (up to 8 total)<input type="file" name="files" accept="image/jpeg,image/png,image/webp,image/avif" multiple></label>'+
 '<p role="status" data-photo-status class="listing-photo-status"></p><ul data-photo-queue class="listing-photo-queue"></ul>'+
 '<fieldset class="settings-editor"><legend>Property videos</legend><p>The first link is the main video. Add up to eight links.</p>'+
 '<div data-listing-videos>'+(propertyVideos(p).length?propertyVideos(p):['']).map(listingVideoField).join('')+'</div>'+
 '<button type="button" class="plain textLink" data-add-video>+ Add video link</button></fieldset>'+
 (a.role==='client'||manager&&['pending','rejected'].includes(p.status)?'':select(canPublish?'Listing status':'Submission','status',
   canPublish?[['draft','Draft'],['published','Published'],['completed','Sold out'],['archived','Archived'],...(p.status==='pending'?[['pending','Pending review']]:[])]:[['pending','Submit for approval'],['draft','Save as draft']],
   p.status==='pending'?'pending':canPublish?p.status||'draft':p.status==='draft'?'draft':'pending')),a.role==='client'?'Send for approval':'Save property'));
 const editor=content.querySelector('form');
 setupListingPhotos(editor);
 setupListingVideos(editor);
 const units=editor.querySelector('.units-editor');
 const add=editor.querySelector('[data-add-unit]');
 function updateRateFields(mode,price,area,unit=false){
   const measure=rateUnits[mode]||'sq ft';
   if(area.dataset.measure&&area.dataset.measure!==measure)area.value='';
   area.dataset.measure=measure;
   area.required=unit&&Boolean(rateUnits[mode]);
   area.labels[0].firstChild.textContent=(unit?'Area':'Property area')+' ('+measure+(area.required?'':', optional')+')';
   area.placeholder=mode==='ankanam'?'e.g. 20':'e.g. 1,200';
   price.labels[0].firstChild.textContent=rateUnits[mode]?'Price per '+measure+' (₹)':
     mode==='onwards'?'Starting amount (₹)':'Fixed price before taxes (₹)';
 }
 const updatePrice=()=>{
   updateRateFields(editor.elements.price_unit.value,editor.elements.price,editor.elements.area_sqft);
   for(const row of units.querySelectorAll('.unit-editor')){
     updateRateFields(row.querySelector('[name="unit_mode"]').value,row.querySelector('[name="unit_price"]'),
       row.querySelector('[name="unit_area"]'),true);
   }
   editor.querySelector('[data-base-price]').disabled=units.childElementCount>0;
   editor.querySelector('[data-base-price]').hidden=units.childElementCount>0;
   add.disabled=units.childElementCount>=100;
 };
 editor.elements.price_unit.onchange=updatePrice;
 units.onchange=updatePrice;
 units.onclick=event=>{
   const remove=event.target.closest('[data-remove-unit]');
   if(remove){remove.closest('.unit-editor').remove();updatePrice();}
 };
 add.onclick=()=>{
   units.insertAdjacentHTML('beforeend',inventoryFields());
   updatePrice();
   units.lastElementChild.querySelector('input').focus();
 };
 updatePrice();
}
$('#themeToggle').onclick=()=>{
 const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
 document.documentElement.dataset.theme=next;
 localStorage.setItem('bhoo-theme',next);
 $('#themeToggle').setAttribute('aria-label','Switch to '+(next==='dark'?'light':'dark')+' theme');
};
const theme=localStorage.getItem('bhoo-theme');
if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme;
if(search)$('#city').onchange=updateAreas;
content.addEventListener('submit',async e=>{
 if(!e.target.matches('form[data-form]'))return;
 e.preventDefault();
 const f=e.target,type=f.dataset.form;
 if(type==='delete-listing'&&!window.confirm('Delete “'+f.dataset.propertyTitle+'”? It will be removed from the website and property dashboard.'))return;
 const data=Object.fromEntries(new FormData(f,e.submitter));
 for(const input of f.querySelectorAll('input[type=checkbox]')) data[input.name]=input.checked;
 const buttons=f.querySelectorAll('button[type=submit]');
 for(const button of buttons)button.disabled=true;
 try{
   if(type==='save-listing'||type==='website-listing'){
     data.units=[...f.querySelectorAll('.unit-editor')].map(row=>({
       label:row.querySelector('[name="unit_label"]').value,
       mode:row.querySelector('[name="unit_mode"]').value,
       price:row.querySelector('[name="unit_price"]').value,
       area_sqft:row.querySelector('[name="unit_area"]').value,
       sold:row.querySelector('[name="unit_status"]').value==='sold'
     }));
     for(const name of ['unit_label','unit_mode','unit_price','unit_area','unit_status'])delete data[name];
     const queue=listingPhotos.get(f);
     const files=[...queue.files];
     data.pictures=data.pictures.split(/\r?\n/).map(url=>url.trim()).filter(Boolean);
     if(files.length+data.pictures.length>8)throw new Error('Add up to eight gallery photos in total.');
     const coverFile=f.elements.cover_file.files[0];
     if(coverFile&&(!coverFile.size||coverFile.size>2000000))throw new Error('The cover image must be 2 MB or smaller.');
     const existingImages=new Set([coverFile?'':data.cover,...data.pictures].filter(Boolean));
     if((!data.id||home.me.role==='client')&&existingImages.size+files.length+Number(Boolean(coverFile))<4)
       throw new Error('Upload at least four distinct property photos.');
     data.videos=[...f.querySelectorAll('[name="video_url"]')].map(input=>input.value.trim()).filter(Boolean);
     delete data.video_url;
     queue.setBusy(true);
     async function uploadPhoto(file){
       if(!queue.uploaded.has(file)){
         queue.render('Uploading photos…');
         queue.uploaded.set(file,(await api('upload',file)).url);
         queue.render('Uploading photos…');
       }
       return queue.uploaded.get(file);
     }
     if(coverFile)data.cover=await uploadPhoto(coverFile);
     delete data.cover_file;
     for(const file of files)data.pictures.push(await uploadPhoto(file));
     queue.render('Saving property…');
     delete data.files;
   }
   if(type==='saved-property')data.saved=data.saved==='true';
   const result=await api(type,type==='settings'?{...data,...websiteDraft}:data);
   if(result.submittedForApproval){
     const dialog=document.createElement('dialog');
     dialog.className='property-dialog';
     dialog.setAttribute('aria-labelledby','submission-confirmation');
     dialog.innerHTML='<h2 id="submission-confirmation">Property submitted</h2><p>Thanks for submitting your property, our Bhoo Realty team will contact you.</p><form method="dialog"><button class="goldBtn">Done</button></form>';
     dialog.addEventListener('close',()=>location.assign('/dashboard#dashboard-properties'),{once:true});
     document.body.append(dialog);
     dialog.showModal();
     return;
   }
   if(type==='delete-listing'){
     const next=new URL(location.href);
     next.searchParams.set('saved','1');
     location.assign(next);
     return;
   }
   if(type==='review-listing'){
     const next=new URL(location.href);
     next.searchParams.set('saved','1');
     next.hash='dashboard-pending-review';
     location.assign(next);
     return;
   }
   if(type==='saved-property'){
     if(route[0]==='dashboard')history.replaceState(null,'','/dashboard#dashboard-saved');
     location.reload();
     return;
   }
   if(type==='profile'){
     if(!result.profileComplete)throw new Error('Your profile is still incomplete.');
     location.assign(completedProfile(home.me)?'/dashboard/profile?saved=1':'/dashboard?saved=1');
     return;
   }
   if(['settings','website-location','website-listing'].includes(type)){
     const section=type==='website-location'?'locations':type==='website-listing'?'properties':'content';
     const next=new URL(websiteSettingsPath,location.origin);
     next.searchParams.set('saved','1');
     next.hash='website-'+section;
     if(location.pathname+location.search===next.pathname+next.search){
       history.replaceState(null,'',next);
       location.reload();
     }else location.assign(next);
     return;
   }
   location.assign(type==='register'?'/dashboard':'/dashboard?saved=1');
 }catch(error){message(error.message);}
 finally{
   listingPhotos.get(f)?.setBusy(false);
   for(const button of buttons)button.disabled=false;
 }
});
const historyControls=[...document.querySelectorAll('[data-history-step]')];
function updateHistoryControls(){
 const navigation=window.navigation;
 for(const button of historyControls){
   const back=button.dataset.historyStep==='back';
   button.disabled=navigation?(back?!navigation.canGoBack:!navigation.canGoForward):back&&history.length<2;
 }
}
for(const button of historyControls){
 button.addEventListener('click',()=>history.go(button.dataset.historyStep==='back'?-1:1));
}
window.navigation?.addEventListener('currententrychange',updateHistoryControls);
window.addEventListener('pageshow',updateHistoryControls);
updateHistoryControls();
const motionGroups=[
 ['.property','fade'],
 ['.dashboard-metric','rise'],
 ['.property-media-lead,.dashboard-property-feature','wipe'],
 ['.property-gallery .property-photo-trigger,.aboutVisual','scrapbook'],
 ['.dashboard-sidebar,.page-heading','pan'],
 ['.dashboard-section,.sectionHead,.property-detail-about,.aboutText,.ctaRow,.inspireText','fade'],
 ['.property-media-group,.propertySearch,.portal-form','pop']
];
const motionObserver=typeof IntersectionObserver==='function'&&
 window.matchMedia('(prefers-reduced-motion: no-preference)').matches?
 new IntersectionObserver(entries=>{
   for(const entry of entries){
     if(!entry.isIntersecting)continue;
     entry.target.classList.add('motion-visible');
     motionObserver.unobserve(entry.target);
   }
 },{threshold:0.08}):null;
function observePageMotion(root){
 if(!motionObserver||document.documentElement.classList.contains('legal-document'))return;
 for(const [selector,effect] of motionGroups){
   root.querySelectorAll(selector).forEach((element,index)=>{
     if(element.hasAttribute('data-motion'))return;
     element.dataset.motion=effect;
     element.style.setProperty('--motion-delay',Math.min(index,4)*48+'ms');
     motionObserver.observe(element);
   });
 }
}
setExternalLinkTargets(document);
observePageMotion(document);
try{
 home=JSON.parse($('#page-data').textContent);
 if(!home.signedIn&&params.get('signin_required')==='1'){
   const next=new URL(location.href);
   next.searchParams.delete('signin_required');
   history.replaceState(null,'',next);
   promptSignIn();
 }
 if(route[0]==='properties'&&route[1]){
   detail(home.property);
   const action=params.get('action');
   if(action==='share'||action==='enquire'&&canEnquire(home.property))
     openPropertyAction(action,home.property.id,home.property.title);
 }
 else if(route[0]==='dashboard'){
   dashboard();
   if(params.has('saved'))message('Saved.');
 }else if(route[0]==='account')account();
}catch(error){
 if(!search && !document.querySelector('.policy-copy'))show('Page unavailable','<p>'+esc(error.message)+'</p>');
}
window.addEventListener('pageshow',async event=>{
 if(!event.persisted||!home)return;
 try{
   const current=await api('session');
   if(current.signedIn!==home.signedIn||current.accountId!==(home.me?.id??null)||current.profileComplete!==!!home.me?.profileComplete||current.suspended!==!!home.me?.suspended)location.reload();
 }catch{}
});
