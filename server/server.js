'use strict';
// ZIFF GEMS · private business backend. Owner data stays on the server.
// Local server suitable for a single owner; requires persistent storage and TLS in live hosting.
const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { testFields, publicView } = require('../lib/product-fields.js');
const ROOT=path.resolve(__dirname,'..');
const PUBLIC=path.join(ROOT,'public');
const UPLOADS=path.join(PUBLIC,'uploads');
const BACKUPS=path.join(__dirname,'backups');
const DATA=path.join(__dirname,'data.json');
const REF=JSON.parse(fs.readFileSync(path.join(ROOT,'api','references.json'),'utf8'));
const PHOTO_MANIFEST=path.join(__dirname,'photo-candidates.json');
const photoCandidates=()=>{try{return JSON.parse(fs.readFileSync(PHOTO_MANIFEST,'utf8'))}catch{return []}};
const PORT=Number(process.env.PORT)||3000;
if(process.env.NODE_ENV==='production')throw new Error('Use api/index.js for Vercel production. This is a localhost-only server.');
const PRODUCTION=false;
const AUTH=path.join(__dirname,'.owner-auth.json');
let ownerAuth;
try {ownerAuth=JSON.parse(fs.readFileSync(AUTH,'utf8'))} catch {
  console.error('Owner password not configured. Run: node scripts/setup-owner.js');
  process.exit(1);
}
if(!ownerAuth.salt||!ownerAuth.hash)throw new Error('Invalid owner credentials file');
const expectedHash=Buffer.from(ownerAuth.hash,'hex');
const verifyPassword=password=>{
 try {const candidate=crypto.scryptSync(String(password||''),ownerAuth.salt,64);
  return candidate.length===expectedHash.length&&crypto.timingSafeEqual(candidate,expectedHash);} catch {return false}
};
if(PRODUCTION&&!process.env.SESSION_SECRET) {
 console.error('Production requires SESSION_SECRET (32+ random characters).'); process.exit(1);
}
if(!fs.existsSync(DATA))fs.copyFileSync(path.join(__dirname,'seed.json'),DATA);
let db=JSON.parse(fs.readFileSync(DATA,'utf8'));
for(const [k,d] of Object.entries({products:[],enquiries:[],events:[],tasks:[],expenses:[],settings:{},referencePhotos:{}})) if(db[k]===undefined)db[k]=d;
let writer=Promise.resolve();
const sessions=new Map();
let lastBackup='';
const hits=new Map();
const now=()=>new Date().toISOString();
const text=(s,max=250)=>String(s==null?'':s).replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,max);
const id=(prefix)=>prefix+'-'+crypto.randomBytes(6).toString('hex').toUpperCase();
const number=(v)=>Number(v);
const clone=(v)=>JSON.parse(JSON.stringify(v));
const owned=(p)=>p&&!p.isReference;
const persist=()=>{const snapshot=JSON.stringify(db,null,2);
 writer=writer.catch(e=>console.error('Previous database write failed:',e)).then(async()=>{
  const tmp=DATA+'.tmp';await fsp.writeFile(tmp,snapshot,{mode:0o600});await fsp.rename(tmp,DATA);
  // Daily local snapshots (private server directory, never exposed as public files).
  const date=new Date().toISOString().slice(0,10);
  if(date!==lastBackup){await fsp.mkdir(BACKUPS,{recursive:true,mode:0o700});
   const dest=path.join(BACKUPS,'data-'+date+'.json');
   const backed=dest+'.tmp'; await fsp.copyFile(DATA,backed);await fsp.rename(backed,dest);
   lastBackup=date;
   const old=(await fsp.readdir(BACKUPS)).filter(n=>/^data-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
   for(const n of old.slice(0,-30))await fsp.unlink(path.join(BACKUPS,n));
  }
 });return writer;};
const send=(res,status,data,head={})=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin',...head});res.end(JSON.stringify(data));};
const fail=(res,code,msg)=>send(res,code,{error:msg});
function body(req,max=2600000){return new Promise((resolve,reject)=>{const chunks=[];let size=0;req.on('data',c=>{size+=c.length;if(size>max){reject(new Error('Body too large'));req.destroy();return}chunks.push(c)});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'))}catch{reject(new Error('Invalid JSON body'))}});req.on('error',reject);});}
function limit(req,group='general',max=90){const key=(req.socket.remoteAddress||'unknown')+':'+group;const time=Date.now();const h=hits.get(key)||{start:time,count:0};if(time-h.start>60000){h.start=time;h.count=0}h.count++;hits.set(key,h);return h.count<=max;}
function cookie(req){const raw=(req.headers.cookie||'').match(/(?:^|;\s*)ziff_session=([a-f0-9]+)/);return raw&&raw[1];}
function isAdmin(req){const token=cookie(req);return !!(token&&sessions.get(token)>Date.now());}
function auth(req,res){if(!isAdmin(req)){fail(res,401,'Business owner sign-in required');return false}return true;}
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return true;try{return new URL(origin).host===req.headers.host}catch{return false}}
function ownerProducts(){return db.products.map(p=>({...p,isReference:false}));}
function refProducts(){return REF.map(p=>({...p,...(db.referencePhotos[p.id]||{}),isReference:true,stock:'Source by enquiry',carat:0,clarity:p.clarity||'Varies by specimen',certificate:'Request documentation for the exact stone',featured:false,priceBasis:'on request'}));}
function allProducts(){return ownerProducts().concat(refProducts());}
function stats(){const productEvents=db.events.filter(e=>e.type==='view').length;const finderEvents=db.events.filter(e=>e.type==='finder').length;return {
 products:db.products.length,published:db.products.filter(p=>p.published&&p.photoConfirmed&&/^\/uploads\//.test(p.image||'')).length,enquiries:db.enquiries.length,
 newLeads:db.enquiries.filter(e=>e.status==='New').length,views:productEvents,finders:finderEvents,
 expenses:db.expenses.reduce((a,x)=>a+x.amount,0),pendingTasks:db.tasks.filter(t=>!t.done).length,
 trend:db.enquiries.reduce((o,e)=>{const day=e.createdAt.slice(0,10);o[day]=(o[day]||0)+1;return o},{}),
 popular:[...new Set(db.events.filter(e=>e.type==='view').map(e=>e.productId))].map(pid=>({id:pid,count:db.events.filter(e=>e.type==='view'&&e.productId===pid).length})).sort((a,b)=>b.count-a.count).slice(0,6)
};}
function validatedProduct(b,old=null){
 const p=old?{...old}:{};
 const name=text(b.name,90),type=text(b.type,45),description=text(b.description,900);
 const priceRaw=String(b.price??'').trim(),price=priceRaw?number(priceRaw):0,carat=number(b.carat);
 if(name.length<3||type.length<2||!Number.isFinite(price)||price<0||price>999999999||!Number.isFinite(carat)||carat<=0||carat>9999)throw new Error('Name, gemstone type and positive carat weight are required; price can be left blank for Price on request');
 const stock=['Available','Limited','Sold','Private'].includes(b.stock)?b.stock:'Private';
 const safeImage=text(b.image,700);
 if(safeImage&&!/^\/uploads\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(safeImage))
  throw new Error('Owner inventory must use a genuine image uploaded to this website');
 const photoConfirmed= b.photoConfirmed===true || b.photoConfirmed==='on';
 if(!!b.published&&(!safeImage||!photoConfirmed))
  throw new Error('To publish a real stock item, upload its genuine photograph and confirm you have permission to use it');
 Object.assign(p,{name,type,description,price,carat,color:text(b.color,60)||'Not specified',cut:text(b.cut,60)||'Not specified',clarity:text(b.clarity,80)||'Not specified',origin:text(b.origin,90)||'Not specified',treatment:text(b.treatment,120)||'Not specified',certificate:text(b.certificate,180)||'Not uploaded',stock,featured:!!b.featured,published:!!b.published,photoConfirmed,image:safeImage,category:text(b.category,60)||'Loose Gemstones',updatedAt:now()});
 Object.assign(p,testFields(b,v=>/^\/uploads\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(v)));
 if(!old){p.id=id('ZG');p.createdAt=now()}
 if(!p.stoneId)p.stoneId=p.id;
 return p;
}
async function route(req,res,p){
 const method=req.method;
 if(!limit(req))return fail(res,429,'Too many requests, please retry shortly');
 if(!['GET','HEAD','OPTIONS'].includes(method)&&!sameOrigin(req))return fail(res,403,'Invalid request origin');
 if(!['GET','HEAD','OPTIONS'].includes(method)&&p.startsWith('/api/admin/')&&req.headers['x-ziff-request']!=='owner-console')
  return fail(res,403,'Missing owner request token');
 if(method==='GET'&&p==='/api/health')return send(res,200,{ok:true,version:'local-dev',mode:'whatsapp-sourcing-owner-workspace',time:now()});
 if(method==='GET'&&p==='/api/config')return send(res,200,{settings:db.settings});
 if(method==='GET'&&p==='/api/research')return send(res,200,{checkedAt:'2026-11-23',references:refProducts(),mode:'gemstone-sourcing-library'});
 if(method==='GET'&&p==='/api/products')return send(res,200,{products:db.products.filter(x=>x.published && x.stock!=='Private'&&x.photoConfirmed&&/^\/uploads\//.test(x.image||'')).map(publicView).concat(refProducts())});
 if(method==='GET'&&p.startsWith('/api/products/')){
   const product=allProducts().find(x=>x.id===decodeURIComponent(p.slice('/api/products/'.length)));
   if(!product||(!product.isReference&&(!product.published||product.stock==='Private'||!product.photoConfirmed||!/^\/uploads\//.test(product.image||''))))return fail(res,404,'Stone not found');
   return send(res,200,{product:publicView(product)});
 }
 if(method==='POST'&&p==='/api/events'){
   if(!limit(req,'events',80))return fail(res,429,'Event limit reached');
   const b=await body(req,6000);if(!['view','finder','compare','wishlist','whatsapp','requirement'].includes(b.type))return fail(res,400,'Invalid event');
   db.events.push({type:b.type,productId:text(b.productId,35),at:now()});if(db.events.length>12000)db.events=db.events.slice(-10000);await persist();return send(res,200,{ok:true});
 }
 if(method==='POST'&&p==='/api/enquiries'){
  if(!limit(req,'enquiries',7))return fail(res,429,'Please try again in a minute');
  const b=await body(req,12000);const name=text(b.name,90),email=text(b.email,160),phone=text(b.phone,40),message=text(b.message,1100),productId=text(b.productId,40);
  if(name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||message.length<8)return fail(res,400,'Enter your name, valid email and a message of at least eight characters');
  const product=allProducts().find(x=>x.id===productId);
  const e={id:id('ENQ'),createdAt:now(),name,email,phone,message,productId:product?.id||'',productName:product?.name||'General enquiry',sourceType:product?.isReference?'Gem library request':'ZIFF GEMS',status:'New',notes:''};
  db.enquiries.push(e);await persist();return send(res,201,{ok:true,id:e.id});
 }
 if(method==='POST'&&p==='/api/admin/login'){
   if(!limit(req,'login',8))return fail(res,429,'Too many login attempts');
   const b=await body(req,5000);if(!verifyPassword(b.password))return fail(res,401,'Incorrect business password');
   const token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+8*3600*1000);
   const header={'set-cookie':`ziff_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${PRODUCTION?'; Secure':''}`};
   return send(res,200,{ok:true},header);
 }
 if(method==='POST'&&p==='/api/admin/logout'){
  const tok=cookie(req);if(tok)sessions.delete(tok);return send(res,200,{ok:true},{'set-cookie':'ziff_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'});
 }
 if(method==='GET'&&p==='/api/admin/session')return send(res,200,{authenticated:isAdmin(req)});
 if(p.startsWith('/api/admin/')&&!auth(req,res))return;
 if(method==='GET'&&p==='/api/admin/dashboard')return send(res,200,{stats:stats(),enquiries:clone(db.enquiries).reverse(),products:ownerProducts(),tasks:clone(db.tasks),expenses:clone(db.expenses),settings:db.settings});
 if(method==='GET'&&p==='/api/admin/photo-candidates')return send(res,200,{rows:photoCandidates(),approved:Object.keys(db.referencePhotos).length});
 if(method==='POST'&&p==='/api/admin/reference-photo'){
   const b=await body(req,10000);const ref=REF.find(x=>x.id===text(b.id,40));
   if(!ref)return fail(res,404,'Unknown gemstone library record');
   if(b.fromLocalCandidate===true){
     const candidate=photoCandidates().find(x=>x.id===ref.id);
     if(b.confirmed!==true||!candidate||candidate.status!=='downloaded-unreviewed'||!/^\/assets\/gem-references\/LIB-[A-Z0-9-]+\.(?:jpg|png|webp)$/.test(candidate.localImage||'')||!/^https:\/\/commons\.wikimedia\.org\/wiki\/File[:%]/.test(candidate.source||'')||!candidate.author||!candidate.licenseName)
       return fail(res,400,'An owner-reviewed local photo candidate is required');
     const local=path.join(PUBLIC,candidate.localImage.slice(1));if(!fs.existsSync(local))return fail(res,400,'Local photo missing');
     db.referencePhotos[ref.id]={image:candidate.localImage,creditUrl:candidate.source,credit:candidate.author+' · '+candidate.licenseName,licenseName:candidate.licenseName,licenseUrl:candidate.licenseUrl||'',imageStatus:'owner-approved-reference',photoSource:'Wikimedia Commons'};
     await persist();return send(res,200,{ok:true,id:ref.id});
   }
   const image=text(b.image,1500),creditUrl=text(b.creditUrl,1200),credit=text(b.credit,300),licenseName=text(b.licenseName,100),licenseUrl=text(b.licenseUrl,500);
   const validImage=/^https:\/\/(?:upload\.wikimedia\.org\/wikipedia\/commons\/|(?:commons|upload)\.wikimedia\.org\/wiki\/Special:FilePath\/)/i.test(image);
   const validSource=/^https:\/\/commons\.wikimedia\.org\/wiki\/File[:%]/i.test(creditUrl);
   if(b.confirmed!==true||!validImage||!validSource||credit.length<4||licenseName.length<2)
    return fail(res,400,'Use a legitimate Wikimedia Commons file, identify author and licence, and confirm the photograph depicts this gemstone variety');
   db.referencePhotos[ref.id]={image,creditUrl,credit,licenseName,licenseUrl,imageStatus:'owner-approved-reference',photoSource:'Wikimedia Commons'};
   await persist();return send(res,200,{ok:true,id:ref.id});
 }
 if(method==='DELETE'&&p.startsWith('/api/admin/reference-photo/')){
   const id=p.slice('/api/admin/reference-photo/'.length);if(!REF.some(x=>x.id===id))return fail(res,404,'Unknown gem');
   delete db.referencePhotos[id];await persist();return send(res,200,{ok:true});
 }
 if(method==='GET'&&p==='/api/admin/backup'){
   const copy=JSON.stringify({format:'ziff-gems-owner-backup-v2',exportedAt:now(),data:db},null,2);
   res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','content-disposition':'attachment; filename="ziff-gems-private-backup.json"','x-content-type-options':'nosniff'});
   res.end(copy);return;
 }

 if(method==='PATCH'&&/^\/api\/admin\/enquiries\/[A-Z0-9-]+$/.test(p)){
   const e=db.enquiries.find(x=>x.id===p.split('/').at(-1));if(!e)return fail(res,404,'Enquiry not found');
   const b=await body(req,7000);if(b.status!==undefined){if(!['New','Contacted','Qualified','Closed'].includes(b.status))return fail(res,400,'Invalid enquiry stage');e.status=b.status;}
   if(b.notes!==undefined)e.notes=text(b.notes,1200);
   e.updatedAt=now();await persist();return send(res,200,{ok:true,enquiry:e});
 }
 if(method==='POST'&&p==='/api/admin/products'){
  const b=await body(req,15000);const product=validatedProduct(b);db.products.push(product);await persist();return send(res,201,{ok:true,product});
 }
 if(/^\/api\/admin\/products\/[A-Z0-9-]+$/.test(p)){
  const product=db.products.find(x=>x.id===p.split('/').at(-1));if(!product)return fail(res,404,'Inventory item not found');
  if(method==='PUT'||method==='PATCH'){const b=await body(req,15000);Object.assign(product,validatedProduct(b,product));await persist();return send(res,200,{ok:true,product});}
  if(method==='DELETE'){db.products=db.products.filter(x=>x.id!==product.id);await persist();return send(res,200,{ok:true});}
 }
 if(method==='POST'&&p==='/api/admin/upload'){
  const b=await body(req,2600000);if(typeof b.data!=='string')return fail(res,400,'Choose an image to upload');
  const match=b.data.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);if(!match)return fail(res,400,'Only JPG, PNG and WebP photos supported');
  const bytes=Buffer.from(match[2],'base64');if(bytes.length<200||bytes.length>1700000)return fail(res,400,'Image must be under 1.7 MB');
  const ext=match[1]==='jpeg'?'jpg':match[1];
  const magic=(ext==='jpg'&&bytes[0]===255&&bytes[1]===216)||(ext==='png'&&bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))||(ext==='webp'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP');
  if(!magic)return fail(res,400,'Invalid image file');
  const file=crypto.randomBytes(12).toString('hex')+'.'+ext;await fsp.mkdir(UPLOADS,{recursive:true});await fsp.writeFile(path.join(UPLOADS,file),bytes);
  return send(res,201,{ok:true,url:'/uploads/'+file});
 }
 if(method==='PUT'&&p==='/api/admin/settings'){
   const b=await body(req,15000);for(const key of ['businessName','tagline','email','phone','whatsapp','instagram','address','about']){
      if(b[key]!==undefined)db.settings[key]=text(b[key],key==='about'?1100:170);
   }
   await persist();return send(res,200,{ok:true,settings:db.settings});
 }
 if(method==='POST'&&p==='/api/admin/tasks'){
   const b=await body(req,8000);const title=text(b.title,180);if(title.length<3)return fail(res,400,'Task title is required');
   const task={id:id('TASK'),title,due:text(b.due,20),done:false,createdAt:now()};db.tasks.unshift(task);await persist();return send(res,201,{ok:true,task});
 }
 if(/^\/api\/admin\/tasks\/[A-Z0-9-]+$/.test(p)){
   const t=db.tasks.find(x=>x.id===p.split('/').at(-1));if(!t)return fail(res,404,'Task not found');
   if(method==='PATCH'){const b=await body(req,8000);if(b.done!==undefined)t.done=!!b.done;if(b.title!==undefined)t.title=text(b.title,180);await persist();return send(res,200,{ok:true,task:t});}
   if(method==='DELETE'){db.tasks=db.tasks.filter(x=>x.id!==t.id);await persist();return send(res,200,{ok:true});}
 }
 if(method==='POST'&&p==='/api/admin/expenses'){
   const b=await body(req,8000);const amount=number(b.amount),label=text(b.label,170);
   if(!Number.isFinite(amount)||amount<=0||amount>999999999||label.length<3)return fail(res,400,'Enter a valid expense label and amount');
   const expense={id:id('EXP'),label,amount:Math.round(amount*100)/100,date:text(b.date,20)||now().slice(0,10),createdAt:now()};db.expenses.unshift(expense);await persist();return send(res,201,{ok:true,expense});
 }
 if(method==='DELETE'&&/^\/api\/admin\/expenses\/[A-Z0-9-]+$/.test(p)){
   db.expenses=db.expenses.filter(x=>x.id!==p.split('/').at(-1));await persist();return send(res,200,{ok:true});
 }
 if(method==='GET'&&p==='/api/admin/export'){
   const cells=[['ID','Date','Customer','Email','Phone','Stone','Message','Status','Private Notes'],...db.enquiries.map(e=>[e.id,e.createdAt,e.name,e.email,e.phone,e.productName,e.message,e.status,e.notes||''])];
   const csv=cells.map(row=>row.map(v=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n');
   res.writeHead(200,{'content-type':'text/csv; charset=utf-8','cache-control':'no-store','content-disposition':'attachment; filename="ziff-gems-leads.csv"'});res.end('\ufeff'+csv);return;
 }
 return fail(res,404,'Unknown API endpoint');
}
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.json':'application/json; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');let p=decodeURIComponent(u.pathname);
  if(p.startsWith('/api/'))return await route(req,res,p);
  if(req.method!=='GET'&&req.method!=='HEAD')return fail(res,405,'Method not allowed');
  if(p==='/'||(!path.extname(p)&&!p.startsWith('/uploads/')))p='/index.html';
  const full=path.resolve(PUBLIC,'.'+p);if(!full.startsWith(PUBLIC+path.sep))return fail(res,403,'Not allowed');
  const file=await fsp.readFile(full).catch(()=>null);if(!file)return fail(res,404,'File not found');
  res.writeHead(200,{'content-type':MIME[path.extname(full).toLowerCase()]||'application/octet-stream',
   'x-content-type-options':'nosniff','x-frame-options':'DENY',
   'cache-control':p.endsWith('.html')?'no-cache':'public, max-age=3600',
   'content-security-policy':"default-src 'self'; img-src 'self' https: data:; connect-src 'self' https://commons.wikimedia.org; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
   'referrer-policy':'strict-origin-when-cross-origin',...(PRODUCTION?{'strict-transport-security':'max-age=31536000; includeSubDomains'}:{})});
  if(req.method==='HEAD')res.end();else res.end(file);
 }catch(e){console.error(e);if(!res.headersSent)return fail(res,e.message==='Body too large'?413:400, e.message==='Invalid JSON body'?'Invalid JSON body':'Request could not be processed');}
});
server.listen(PORT,'127.0.0.1',()=>console.log('ZIFF GEMS local development running: http://localhost:'+PORT));
