import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir=new URL('../public/product/',import.meta.url);
const assets=[
 ['jet-official-motion-cbb04848.webm','https://jetshr.com.br/video/scooter-turn-960.webm?v=cbb04848','cbb04848235edc8a2d1acadee54a3501b10c3b0a47175b308788b5d0f7b7e2ac'],
 ['jet-official-motion-82ffb2af.mov','https://jetshr.com.br/video/scooter-turn-960.mov?v=82ffb2af','82ffb2af8d90905d9160b6d3f9722e8ce6102567d6f691c442d1b7c3c853dea4']
];
const hash=b=>createHash('sha256').update(b).digest('hex');
await mkdir(dir,{recursive:true});
await Promise.all(assets.map(async ([name,url,sha])=>{
 const path=new URL(name,dir);
 try{if(hash(await readFile(path))===sha){console.log('[JET] verified cached '+name);return;}}catch{}
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('HTTP '+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());
  if(hash(bytes)!==sha)throw Error('SHA256 mismatch');
  await writeFile(path,bytes);console.log('[JET] verified original '+name+' '+bytes.length+' bytes');
 }catch(e){console.warn('[JET] Local original unavailable: '+name+'; client will try original URL, then still. '+e.message);}
}));
