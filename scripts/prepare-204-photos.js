#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const base=path.resolve(__dirname,'..'),manifest=path.join(base,'server/photo-candidates.json'),out=path.join(base,'public/assets/gem-references');
const gems=require(path.join(base,'api/references.json'));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const max=Number((process.argv.find(x=>x.startsWith('--limit='))||'--limit=204').split('=')[1])||204;
const retryOnly=process.argv.includes('--retry-only');
const start=Number((process.argv.find(x=>x.startsWith('--start='))||'--start=0').split('=')[1])||0;
const pause=Number(process.env.ZIFF_PHOTO_DELAY_MS||400);
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/colour/g,'color').replace(/[^a-z0-9]+/g,' ').trim();
const scrub=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim().slice(0,300);
const clean=s=>norm(s).split(' ').filter(x=>x.length>2&&!['the','and','gem','stone','stones','natural','gemstone','cultured','created','laboratory','lab','synthetic'].includes(x));
const reject=/\b(cartoon|logo|illustration|diagram|drawing|render|generated|poster|painting|sketch|chart|screenshot|mockup|vector|certificate|map)\b/i;
const licenses=/^(cc by(?:-sa)?(?:[- ]?[1-9](?:\.[0-9])?)?|cc0(?:[- ]?1\.0)?|public domain|pd-old|pd-author|pd-self|pd-us)/i;
const special={
 'Ethiopian / Welo Opal':['Welo Opal','Ethiopian Opal'],
 'Sphene / Titanite':['Sphene','Titanite'],
 'Larimar (Pectolite)':['Larimar'],
 'Heliodor / Golden Beryl':['Heliodor','Golden Beryl'],
 'Rainbow Moonstone (Labradorite)':['Rainbow Moonstone'],
 'Black Tourmaline (Schorl)':['Schorl','Black Tourmaline'],
 'Akoya Pearl':['Akoya Pearl'],
 'Bi-colour Tourmaline':['Bicolor Tourmaline'],
 'Colour-change Sapphire':['Color Change Sapphire'],
 'Colour-change Garnet':['Color Change Garnet'],
 'Paraíba Tourmaline':['Paraiba Tourmaline'],
 'Bi-colour Tourmaline':['Bicolor Tourmaline','Bi colour Tourmaline']
};
function names(g){let a=[...(special[g.name]||[]),g.name.replace(/\s*\([^)]*\)/g,'').trim()];return [...new Set(a)].filter(Boolean)}
async function timed(url,accept='application/json'){const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),18000);
 try{const r=await fetch(url,{signal:ctrl.signal,headers:{'User-Agent':'ZIFFGemsPhotoCatalog/1.0 (commercial attribution research)','Accept':accept}});if(!r.ok)throw Error('HTTP '+r.status);return r}finally{clearTimeout(t)}}
async function search(g){const found=[];const seen=new Set();for(const n of names(g).slice(0,3)){
 const par=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',gsrsearch:n+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'35',prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:'900'});
 const data=await (await timed('https://commons.wikimedia.org/w/api.php?'+par)).json();const must=clean(n);
 for(const page of data.query?.pages||[]){const info=page.imageinfo?.[0],title=(page.title||'').replace(/^File:/,'').replace(/\.[^.]+$/,'');
  if(!info||!['image/jpeg','image/png','image/webp'].includes(info.mime)||reject.test(title)||!must.every(w=>norm(title).split(' ').includes(w)))continue;
  const ext=info.extmetadata||{},lic=scrub(ext.LicenseShortName?.value),artist=scrub(ext.Artist?.value),url=info.thumburl||info.url,source=info.descriptionurl;
  if(!licenses.test(lic)||!artist||!url||!/^https:\/\/upload\.wikimedia\.org\//.test(url)||!/^https:\/\/commons\.wikimedia\.org\/wiki\/File[:%]/.test(source||'')||seen.has(source))continue;
  seen.add(source);
  let score=must.length*6+(norm(title).startsWith(norm(n))?30:0)+(norm(title).includes(norm(n))?12:0)+(/gem|crystal|faceted|pearl|specimen|rough|cabochon/.test(norm(title))?5:0)-(/shop|necklace|ring|collection/.test(norm(title))?5:0);
  found.push({score,source,photoUrl:url,sourceTitle:page.title,author:artist,licenseName:lic,licenseUrl:scrub(ext.LicenseUrl?.value),query:n});
 }
 if(found.length>=4)break;await delay(pause);
 }return found.sort((a,b)=>b.score-a.score)}
async function download(url){const resp=await timed(url,'image/jpeg,image/png,image/webp');if(!/^https:\/\/upload\.wikimedia\.org\//.test(resp.url))throw Error('Wrong download host');
 const chunks=[],reader=resp.body.getReader();let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3*1024*1024){await reader.cancel();throw Error('Too large')}chunks.push(Buffer.from(value))}
 const file=Buffer.concat(chunks),ext=file[0]===255&&file[1]===216?'jpg':file.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))?'png':file.toString('ascii',0,4)==='RIFF'&&file.toString('ascii',8,12)==='WEBP'?'webp':'';
 if(!ext||size<1000)throw Error('Not a usable bitmap');return {file,ext,sha256:crypto.createHash('sha256').update(file).digest('hex')}}
async function run(){await fs.promises.mkdir(out,{recursive:true});let rows=JSON.parse(fs.readFileSync(manifest,'utf8'));
 const byId=new Map(rows.map(x=>[x.id,x]));const usedLinks=new Set(rows.filter(x=>x.status==='downloaded-unreviewed').map(x=>x.source));const usedHashes=new Set(rows.filter(x=>x.status==='downloaded-unreviewed').map(x=>x.sha256));
 for(const [n,g] of gems.slice(start,start+max).entries()){
  const prev=byId.get(g.id)||{};if(prev.status==='downloaded-unreviewed')continue;if(retryOnly&&prev.status==='not-processed')continue;
  const row={id:g.id,name:g.name,category:g.category,status:'not-found',localImage:'',source:'',author:'',licenseName:'',licenseUrl:'',notes:'No matching licensed file found; research manually',checkedAt:new Date().toISOString()};
  try{for(const choice of await search(g)){
   if(usedLinks.has(choice.source))continue;
   try{const pic=await download(choice.photoUrl);if(usedHashes.has(pic.sha256))continue;
    const filename=g.id+'.'+pic.ext;if(!/^LIB-[A-Z0-9-]+\.(jpg|png|webp)$/.test(filename))throw Error('Invalid id');
    const dest=path.join(out,filename);await fs.promises.writeFile(dest+'.tmp',pic.file);await fs.promises.rename(dest+'.tmp',dest);
    Object.assign(row,choice,{localImage:'/assets/gem-references/'+filename,sha256:pic.sha256,status:'downloaded-unreviewed',notes:'Exact-name candidate downloaded; requires human identity and licence review'});
    usedLinks.add(choice.source);usedHashes.add(pic.sha256);break;
   }catch(e){row.notes='Downloaded file failed: '+e.message}
  }}catch(e){row.status='network-error';row.notes='Wikimedia lookup failed: '+e.message}
  byId.set(g.id,row);rows=gems.map(x=>byId.get(x.id)||{id:x.id,name:x.name,category:x.category,status:'not-processed'});
  await fs.promises.writeFile(manifest+'.tmp',JSON.stringify(rows,null,2));await fs.promises.rename(manifest+'.tmp',manifest);
  console.log(`${n+1}/${Math.min(max,gems.length-start)}  ${row.status.padEnd(24)} ${g.name}`);await delay(pause);
 }
 const completed=rows.filter(x=>x.status==='downloaded-unreviewed').length;
 console.log(`Done: ${completed}/${gems.length} image candidates; 204 human reviews required before fully approved.`);
 console.log('Open Owner → Catalogue Photos to approve individual candidate photos.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
