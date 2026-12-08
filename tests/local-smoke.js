'use strict';
// No network, npm install, or merchant business data required.
const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');const os=require('node:os');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ziff-v6-smoke-'));
const port=36000+Math.floor(Math.random()*10000);
let srv;
async function run(){
 for(const dir of ['public','server','scripts','api','lib'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true,filter:p=>!p.endsWith('.owner-auth.json')});
 const setup=spawnSync(process.execPath,[path.join(tmp,'scripts/setup-owner.js')],{encoding:'utf8'});
 assert.equal(setup.status,0,setup.stderr);
 const found=setup.stdout.match(/\n([A-Za-z0-9!@#$%]{20,})\n/);assert(found,'Generated owner password missing');
 const password=found[1];
 srv=spawn(process.execPath,[path.join(tmp,'server/server.js')],{cwd:tmp,env:{...process.env,PORT:String(port),HOST:'127.0.0.1'}});
 let errors='';srv.stderr.on('data',d=>{errors+=d.toString()});
 const base='http://127.0.0.1:'+port;
 for(let i=0;i<80;i++){
  try{const r=await fetch(base+'/api/health');if(r.ok)break}catch{}
  await new Promise(r=>setTimeout(r,85));
  if(i===79)throw new Error('server did not become healthy '+errors)
 }
 const api=async(p,method='GET',obj,headers={})=>{const r=await fetch(base+p,{method,headers:{...(obj?{'Content-Type':'application/json'}:{}),...headers},body:obj?JSON.stringify(obj):undefined});let data;try{data=await r.json()}catch{}return {status:r.status,data,headers:r.headers}};
 const products=await api('/api/products');assert.equal(products.status,200);assert.equal(products.data.products.length,204);
 const sources=products.data.products.filter(p=>p.isReference);assert.equal(sources.length,204);
 assert(sources.filter(p=>p.image).length===99,'At least 19 researched real Wikimedia images should be attached');
 assert.equal(sources.length,204);
 assert.equal(sources.find(p=>p.name==='Akoya Pearl').image.toLowerCase().includes('akoya%20pearls'),true);
 assert.equal(sources.find(p=>p.name==='Alexandrite').image.includes('Alexandrite.jpg'),true);
 assert.equal((await api('/api/admin/dashboard')).status,401);
 assert.equal((await api('/api/admin/login','POST',{password})).status,403,'missing owner request header should fail');
 let login=await api('/api/admin/login','POST',{password},{'X-ZIFF-Request':'owner-console'});assert.equal(login.status,200,JSON.stringify(login.data));
 const cookie=login.headers.get('set-cookie').split(';')[0];const admin={'Cookie':cookie,'X-ZIFF-Request':'owner-console'};
 assert.equal((await api('/api/admin/dashboard','GET',null,admin)).status,200);
 const approved=await api('/api/admin/reference-photo','POST',{id:'LIB-AGATE',image:'https://commons.wikimedia.org/wiki/Special:FilePath/Agate_specimen.jpg?width=900',creditUrl:'https://commons.wikimedia.org/wiki/File:Agate_specimen.jpg',credit:'Anders Sandberg · CC BY 2.0',licenseName:'CC BY 2.0',confirmed:true},admin);assert.equal(approved.status,200,JSON.stringify(approved.data));
 assert((await api('/api/products')).data.products.find(p=>p.id==='LIB-AGATE').image.includes('Agate_specimen.jpg'));
 const deny=await api('/api/admin/reference-photo','POST',{id:'LIB-RUBY',image:'https://evil.example.com/ruby.jpg',creditUrl:'https://evil.example.com',credit:'Fake',licenseName:'CC BY',confirmed:true},admin);assert.equal(deny.status,400);
 const baseItem={name:'Real Blue Sapphire 2.25 ct',type:'Sapphire',carat:2.25,description:'Actual photographed stone',stock:'Available',published:true,featured:true,photoConfirmed:true};
 const invalid=await api('/api/admin/products','POST',baseItem,admin);assert.equal(invalid.status,400,'No actual photo must block publishing');
 const draft=await api('/api/admin/products','POST',{...baseItem,published:false,photoConfirmed:false},admin);assert.equal(draft.status,201,'Unpublished draft can be saved');
 const upload=await api('/api/admin/upload','POST',{data:'data:image/png;base64,'+fs.readFileSync(path.join(root,'tests/fixture.png')).toString('base64')},admin);
 assert.equal(upload.status,201,JSON.stringify(upload.data));
 const newItem=await api('/api/admin/products','POST',{...baseItem,image:upload.data.url},admin);
 assert.equal(newItem.status,201,JSON.stringify(newItem.data));
 const revised=await api('/api/products');assert.equal(revised.data.products.length,205);
 const publicGem=revised.data.products.find(p=>p.id===newItem.data.product.id);assert.equal(publicGem.image,upload.data.url);
 // tiers: a 'verified' stone must not expose its report; a 'tested' stone must.
 const vItem=await api('/api/admin/products','POST',{...baseItem,image:upload.data.url,tier:'verified',testSource:'GIA',testDate:'2026-12-01',reportNumber:'2141234567'},admin);assert.equal(vItem.status,201,JSON.stringify(vItem.data));
 const tItem=await api('/api/admin/products','POST',{...baseItem,image:upload.data.url,tier:'tested',testSource:'GIA',testDate:'2026-12-01',reportNumber:'7654321098'},admin);assert.equal(tItem.status,201);
 const tiered=(await api('/api/products')).data.products;
 const pv=tiered.find(p=>p.id===vItem.data.product.id),pt=tiered.find(p=>p.id===tItem.data.product.id);
 assert.equal(pv.reportNumber,undefined,'report hidden for report-on-request stones');assert.equal(pt.reportNumber,'7654321098');
 assert.equal((await api('/api/admin/products','POST',{...baseItem,tier:'tested',testSource:'GIA',testDate:'2026-12-01'},admin)).status,400,'lab test needs a report number');
 assert(!JSON.stringify(revised.data).includes('expenses'), 'never leak admin data');
 const loginFailed=await api('/api/admin/login','POST',{password:'ZIFF-DEMO-2026'},{'X-ZIFF-Request':'owner-console'});
 assert.equal(loginFailed.status,401,'old default password disabled');
 const patched=await api('/api/admin/products/'+newItem.data.product.id,'PUT',{...baseItem,image:'https://example.com/example.jpg'},admin);assert.equal(patched.status,400,'External product photos blocked');
 const backup=await api('/api/admin/dashboard','GET',null,admin);assert.equal(backup.data.stats.published,3);
 const disk=JSON.parse(fs.readFileSync(path.join(tmp,'server/data.json'),'utf8'));assert.equal(disk.products.length,4);
 assert(fs.existsSync(path.join(tmp,'server/backups')),'Private backup should exist');
 const stockPic=await fetch(base+upload.data.url);assert.equal(stockPic.status,200);assert.equal(stockPic.headers.get('content-type'),'image/png');
 const homepage=await fetch(base+'/');const markup=await homepage.text();assert.equal(homepage.status,200);assert(markup.includes('ZIFF GEMS'));
 assert(markup.includes('gemstone'));
 assert(!markup.includes('Private Owner Workspace'),'Owner marketing must not be promoted in the public header');
 console.log('PASS 204 sourcing entries; ≥19 sourced real reference images; photo review approval;  no fabricated public stock; password setup/auth; secure actual-photo publishing; private admin; uploads; server persistence; backup; homepage');
}
run().then(()=>{srv?.kill();try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}process.exit(0)}).catch(e=>{console.error(e);srv?.kill();try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}process.exit(1)});
