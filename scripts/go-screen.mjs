// Usage: node scripts/go-screen.mjs sync <40-character SHA> | check
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const usage = () => {
  console.error('Usage: node scripts/go-screen.mjs sync <40-character lowercase SHA> | check');
  process.exitCode = 1;
};
const validPath = (name) => typeof name === 'string' && name.length > 0 &&
  !name.includes('\\') && name.split('/').every((part) => part && part !== '.' && part !== '..');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const root = path.resolve(process.env.GO_SCREEN_ROOT || path.join(import.meta.dirname, '..'));
const manifestPath = path.join(root, 'web/go-screen.json');
const output = path.join(root, 'web/go');

async function readManifest() {
  const info = await fs.lstat(manifestPath);
  if (info.isSymbolicLink() || !info.isFile()) throw Error('web/go-screen.json: unsafe manifest');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  if (!manifest || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) throw Error('invalid manifest');
  for (const name of Object.keys(manifest.files)) if (!validPath(name)) throw Error(`invalid path: ${name}`);
  return manifest;
}

async function walk(dir, prefix = '') {
  let names;
  try { names = await fs.readdir(dir); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const found = [];
  for (const name of names) {
    const rel = prefix ? `${prefix}/${name}` : name;
    const full = path.join(dir, name);
    const info = await fs.lstat(full);
    if (info.isSymbolicLink()) found.push({ name: rel, link: true });
    else if (info.isDirectory()) found.push(...await walk(full, rel));
    else found.push({ name: rel, link: false });
  }
  return found;
}

async function check() {
  const manifest = await readManifest();
  const actual = await walk(output);
  const listed = new Set(Object.keys(manifest.files));
  let bad = false;
  for (const name of [...listed].sort()) {
    const entry = actual.find((item) => item.name === name);
    if (!entry) { console.error(`${name}: missing`); bad = true; continue; }
    if (entry.link) { console.error(`${name}: symbolic link`); bad = true; continue; }
    const file = path.join(output, ...name.split('/'));
    if (!(await fs.lstat(file)).isFile()) { console.error(`${name}: not a file`); bad = true; continue; }
    const recorded = manifest.files[name];
    if (!recorded) { console.error(`${name}: hash not recorded`); bad = true; continue; }
    const data = await fs.readFile(file);
    if (hash(data) !== recorded) { console.error(`${name}: content differs`); bad = true; }
  }
  for (const entry of actual) if (!listed.has(entry.name)) { console.error(`${entry.name}: extra`); bad = true; }
  if (bad) process.exitCode = 1;
}

async function fetchOne(name, sha) {
  const source = process.env.GO_SCREEN_SOURCE;
  if (source) return fs.readFile(path.join(source, ...name.split('/')));
  const url = `https://raw.githubusercontent.com/yuta-yoshinaga/go_trumpcards/${sha}/${name}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 2) throw error;
    } finally { clearTimeout(timer); }
  }
}

async function sync(sha) {
  const manifest = await readManifest();
  const names = Object.keys(manifest.files).sort();
  const contents = new Map();
  let next = 0;
  const workers = Array.from({ length: Math.min(8, names.length) }, async () => {
    while (next < names.length) {
      const name = names[next++];
      try { contents.set(name, await fetchOne(name, sha)); }
      catch { throw Error(`cannot read ${name}`); }
    }
  });
  try { await Promise.all(workers); } catch (error) { console.error(error.message); process.exitCode = 1; return; }

  const web = path.join(root, 'web');
  try {
    const info = await fs.lstat(web);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error('unsafe web directory');
  } catch (error) { if (error.code !== 'ENOENT') throw error; await fs.mkdir(web, { recursive: true }); }
  await fs.rm(output, { recursive: true, force: true });
  await fs.mkdir(output, { recursive: true });
  for (const name of names) {
    const target = path.join(output, ...name.split('/'));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents.get(name));
    manifest.files[name] = hash(contents.get(name));
  }
  manifest.commit = sha;
  manifest.files = Object.fromEntries(Object.keys(manifest.files).sort().map((name) => [name, manifest.files[name]]));
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === 'check') {
  check().catch((error) => { console.error(error.message); process.exitCode = 1; });
} else if (args.length === 2 && args[0] === 'sync' && /^[0-9a-f]{40}$/.test(args[1])) {
  sync(args[1]).catch((error) => { console.error(error.message); process.exitCode = 1; });
} else usage();
