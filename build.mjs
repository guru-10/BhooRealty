import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
const [html,client,worker,policySource,styles,display]=await Promise.all(['index.html','client.js','worker.mjs','policies.json','ui.css','listing-display.js'].map(file=>readFile(file,'utf8')));
const callingCodes=JSON.parse(await readFile('calling-codes.json','utf8'));
const phoneData='const CALLING_CODES='+JSON.stringify(callingCodes)+';\nconst canOptIn=role=>role==="user"||role==="client";\n';
const js=phoneData+display+'\n'+client;
const policies=JSON.parse(policySource);
const defaultCopy=Object.fromEntries([...html.matchAll(/<!--copy:([a-z_]+)-->(.*?)<!--\/copy-->/gs)].map(
 ([,key,markup])=>[key,markup.replace(/<br>/g,' ').replace(/<[^>]+>/g,'')]
));
const logo=await readFile('logo.webp');
const fingerprint=value=>createHash('sha256').update(value).digest('hex').slice(0,12);
const clientPath='/assets/client-'+fingerprint(js)+'.js';
const logoPath='/assets/logo-'+fingerprint(logo)+'.webp';
const page=html.replace('</head>','<style>'+styles+'</style></head>').replaceAll('/client.js',clientPath).replaceAll('/logo.webp',logoPath);
await writeFile('dist/server/index.js','const HTML='+JSON.stringify(page)+';\nconst CLIENT='+JSON.stringify(js)+';\nconst POLICIES='+JSON.stringify(policies)+';\nconst CLIENT_PATH='+JSON.stringify(clientPath)+';\nconst LOGO_PATH='+JSON.stringify(logoPath)+';\nconst LOGO='+JSON.stringify(logo.toString('base64'))+';\nconst DEFAULT_COPY='+JSON.stringify(defaultCopy)+';\n'+phoneData+display+'\n'+worker);
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
