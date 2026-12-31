/* Copies the shop's photos from storage into /p/ as fixed website files. Cloudflare serves those free, without the
   daily limit that /img/ has. Runs by itself on GitHub (.github/workflows/photos.yml). By hand: node tools/photos.mjs
   A photo that is not copied yet still shows, through /img/. */
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = await readFile(join(root, 'supabase-config.js'), 'utf8');
const DB = cfg.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0]; const KEY = cfg.match(/sb_publishable_[\w-]+/)[0];
const OK = /^[a-z]+\/[A-Za-z0-9_-]+(\.w(-s)?)?\.(webp|jpg|jpeg|png)$/;
const r = await fetch(DB + '/rest/v1/store_docs?select=data&key=eq.public', { headers: { apikey: KEY } });
if (!r.ok) throw new Error('Shop data: ' + r.status);
const text = JSON.stringify((await r.json())[0].data);
const want = new Set();
for (const m of text.matchAll(/\/storage\/v1\/object\/public\/media\/([A-Za-z0-9_\-./]+)/g)) {
  if (!OK.test(m[1])) continue; want.add(m[1]);
  if (/\.w\.(webp|jpg)$/.test(m[1])) want.add(m[1].replace(/\.w\.(webp|jpg)$/, '.w-s.$1'));
}
if (!want.size) throw new Error('No photos found. Nothing changed.');
const dir = join(root, 'p'); const have = new Set();
for (const e of await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])) if (e.isFile()) have.add(join(e.parentPath || e.path, e.name).slice(dir.length + 1).replace(/\\/g, '/'));
let added = 0, gone = 0;
for (const p of want) {
  if (have.has(p)) continue;
  const f = await fetch(DB + '/storage/v1/object/public/media/' + p); const b = Buffer.from(await f.arrayBuffer());
  if (!f.ok || !/^image\/(webp|jpeg|png)$/.test(f.headers.get('content-type') || '') || b.length > 3e6) { console.log('skipped', p, f.status); continue; }
  await mkdir(dirname(join(dir, p)), { recursive: true }); await writeFile(join(dir, p), b); have.add(p); added++;
}
for (const p of [...have]) if (!want.has(p)) { await rm(join(dir, p)); have.delete(p); gone++; }
await writeFile(join(root, 'photos.js'), '/* made by tools/photos.mjs: photos that are fixed files under /p/ */\nwindow.RELAXO_PHOTOS = ' + JSON.stringify([...have].sort()) + ';\n');
console.log(`${have.size} photos, ${added} added, ${gone} removed`);
