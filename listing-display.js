const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value);
const options=(array,current)=>array.map(entry=>{const [key,label]=Array.isArray(entry)?entry:[entry,entry];return '<option value="'+esc(key)+'" '+(key===current?'selected':'')+'>'+esc(label)+'</option>';}).join('');
function pictures(property){
 try {
   const images=JSON.parse(property.pictures||'[]');
   return Array.isArray(images)?images.filter(image=>typeof image==='string'):[];
 }catch{return [];}
}
const propertyUrl=id=>'/properties/'+encodeURIComponent(id);
const cover=p=>p.cover||pictures(p)[0];
const pricingModes=[['total','Fixed + taxes'],['onwards','Starting price onwards'],['sqft','Per sq ft'],['ankanam','Per Ankanam']];
const rateUnits={sqft:'sq ft',ankanam:'Ankanam'};
const pricingMode=p=>Object.hasOwn(rateUnits,p.price_unit)?p.price_unit:p.price_onwards?'onwards':'total';
const unitsOf=p=>JSON.parse(p.units||'[]');
const unitAvailability=p=>{
 const units=unitsOf(p);
 const available=units.filter(unit=>!unit.sold).length;
 return {total:units.length,available};
};
const canEnquire=p=>{
 const availability=unitAvailability(p);
 return p.status==='published'&&(!availability.total||availability.available>0);
};
const total=p=>rateUnits[pricingMode(p)]?(Number(p.area_sqft)>0?p.price*p.area_sqft:null):p.price;
const priceLabel=p=>{
 const mode=pricingMode(p);
 return mode==='onwards'?'From '+money(p.price)+' onwards':money(p.price)+(rateUnits[mode]?' / '+rateUnits[mode]:' + taxes');
};
const unitPrice=unit=>({price:unit.price,price_unit:rateUnits[unit.mode]?unit.mode:'total',price_onwards:unit.mode==='onwards',area_sqft:unit.area_sqft});
function priceSummary(p){
 const inventory=unitAvailability(p);
 const label=inventory.total?(inventory.available?'From '+money(total(p)):'Sold out'):priceLabel(p);
 const area=p.area_sqft?Number(p.area_sqft).toLocaleString('en-IN')+' '+(rateUnits[pricingMode(p)]||'sq ft'):'';
 const note=inventory.total?inventory.available+' of '+inventory.total+' available':
   rateUnits[pricingMode(p)]&&area?'Estimated total '+money(total(p))+' · '+area:area;
 return '<strong class="listing-price">'+label+'</strong>'+(note?'<p class="price-total">'+note+'</p>':'');
}

const actionIcons={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4m-6.6 7 6.6 4"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 whatsapp:'<path d="M21 11.7a9 9 0 0 1-13.3 7.9L3 21l1.4-4.5A9 9 0 1 1 21 11.7Z"/><path d="M9 8c-1.5 4 4 8 6 7l1-1-2-1-1 1c-2-1-3-2-3-3l1-1-1-2Z"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
function actionIcon(name){
 return '<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+actionIcons[name]+'</svg>';
}
function iconLabel(label){
 return ' aria-label="'+esc(label)+'" title="'+esc(label)+'"';
}

function propertyAction(label,action,p,style='textLink'){
 const iconOnly=action==='share';
 return '<button type="button" class="'+(iconOnly?'icon-action':style)+'"'+
   (iconOnly?iconLabel('Share property'):'')+' data-property-action="'+action+'" data-property-id="'+esc(p.id)+
   '" data-property-title="'+esc(p.title)+'">'+(iconOnly?actionIcon('share'):esc(label))+'</button>';
}
function enquiryWhatsApp(contact,title,address,buyer){
 const text=['Hello BhooRealty, I am interested in this property:',title,address];
 if(buyer)text.push('Buyer: '+buyer);
 return 'https://wa.me/'+contact+'?text='+encodeURIComponent(text.join('\n'));
}

function propertyMedia(property){
 const value=property.video;
 if(!value)return {videos:[],map:null};
 if(!value.startsWith('[')&&!value.startsWith('{'))return {videos:[value],map:null};
 try{
   const data=JSON.parse(value);
   const videos=Array.isArray(data)?data:data?.videos;
   return {videos:Array.isArray(videos)?videos.filter(link=>typeof link==='string'):[],map:data?.map??null,rera:data?.rera??null};
 }catch{return {videos:[],map:null};}
}
const propertyVideos=property=>propertyMedia(property).videos;

function mapsAddress(value){
 const address=URL.parse(value);
 if(!address||address.protocol!=='https:'||address.port||address.username||address.password)return null;
 return address;
}
function isShortMapsLink(address){
 return address.hostname==='maps.app.goo.gl'||
   (address.hostname==='goo.gl'&&address.pathname.startsWith('/maps/'));
}
function mapPin(address){
 if(!['google.com','www.google.com','maps.google.com','google.co.in','www.google.co.in','maps.google.co.in'].includes(address.hostname))return '';
 if(!address.hostname.startsWith('maps.')&&!/^\/maps(?:\/|$)/.test(address.pathname))return '';
 const data=address.href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
 const coordinates=(address.searchParams.get('query')||address.searchParams.get('q')||'').trim()
   .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)||data;
 if(!coordinates)return '';
 const lat=Number(coordinates[1]),lng=Number(coordinates[2]);
 return Math.abs(lat)<=90&&Math.abs(lng)<=180?lat+','+lng:'';
}

function reraDetails(property){
 const rera=propertyMedia(property).rera;
 if(!rera?.number||typeof rera.website!=='string')return '';
 const authority=URL.parse(rera.website);
 if(authority?.protocol!=='https:')return '';
 return '<p class="rera-details">RERA registration <strong>'+esc(rera.number)+'</strong> · '+
   '<a class="textLink" href="'+esc(authority.href)+'" target="_blank" rel="noopener">Authority website</a></p>';
}
