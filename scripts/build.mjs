import { mkdir, cp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'dist');
if(path.dirname(target)!==root || path.basename(target)!=='dist') throw new Error('Invalid generated output target');
await rm(target,{recursive:true,force:true});
await mkdir(target, {recursive: true});
await cp(path.join(root, 'public'), target, {recursive: true});
await mkdir(path.join(target, 'src'), {recursive: true});
await cp(path.join(root, 'src/engine.mjs'), path.join(target, 'src/engine.mjs'));
for (const folder of ['docs','pipeline']) {
  await cp(path.join(root,folder),path.join(target,folder),{recursive:true,filter:source=>{
    const relative=path.relative(path.join(root,folder),source);
    return !relative.split(path.sep).some(part=>part==='tests'||part==='__pycache__'||part.startsWith('tmp'))&&!source.endsWith('.pyc');
  }});
}
for (const name of ['README.md','PRODUCT.md']) {
  await cp(path.join(root,name),path.join(target,name));
}
const index = await readFile(path.join(target,'index.html'),'utf8');
if (!index.includes('Sentinel') && !index.includes('SENTINEL')) throw new Error('Unexpected entrypoint');
const manifest = JSON.parse(await readFile(path.join(root,'.openai/hosting.json'),'utf8'));
manifest.static={directory:'dist'};
await writeFile(path.join(root,'.openai/hosting.json'),JSON.stringify(manifest,null,2)+'\n');
const files = await readdir(target,{recursive:true});
console.log(`Static browser demo built: ${files.length} entries. Live ingestion requires the separate Node service.`);
