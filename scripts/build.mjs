// Bundles src/ into ONE self-contained HTML file: dist/lie-detector-alarm.html
//
//   npm run build        build once
//   npm run dev          rebuild whenever src/ or custom/ changes
//
// Art in custom/ overrides src/assets/ by name, e.g. custom/background.jpg
// replaces src/assets/background.svg. custom/ is git-ignored, so personal art
// never ends up in the repo.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { watch, existsSync } from 'node:fs';
import { extname, basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const CUSTOM = join(ROOT, 'custom');
const OUT = join(ROOT, 'dist', 'lie-detector-alarm.html');

const MIME = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2',
};

async function dataUri(file) {
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  return `data:${type};base64,${(await readFile(file)).toString('base64')}`;
}

/** custom/<name>.<any ext> wins over src/assets/<name>.<ext> */
async function resolveAsset(rel) {
  const name = basename(rel, extname(rel));
  if (existsSync(CUSTOM)) {
    const hit = (await readdir(CUSTOM)).find((f) => basename(f, extname(f)) === name && MIME[extname(f).toLowerCase()]);
    if (hit) return { file: join(CUSTOM, hit), custom: true };
  }
  return { file: join(SRC, rel), custom: false };
}

export async function buildOnce({ minify = true } = {}) {
  let html = await readFile(join(SRC, 'index.html'), 'utf8');

  // 1. inline stylesheets, and the files they reference with url() (fonts)
  for (const [tag, href] of [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">/g)]) {
    let css = await readFile(join(SRC, href), 'utf8');
    for (const [ref, rel] of [...css.matchAll(/url\("([^"]+)"\)/g)]) {
      if (rel.startsWith('data:') || /^https?:/.test(rel)) continue;
      const uri = await dataUri(join(SRC, dirname(href), rel));
      css = css.replace(ref, () => `url("${uri}")`);
    }
    html = html.replace(tag, () => `<style>\n${css}</style>`);
  }

  // 2. bundle the JS modules into one script
  const js = await build({
    entryPoints: [join(SRC, 'js', 'main.js')],
    bundle: true, format: 'iife', minify, write: false, target: 'es2022', legalComments: 'none',
  });
  html = html.replace('<script type="module" src="js/main.js"></script>', () => `<script>${js.outputFiles[0].text}</script>`);

  // 3. inline assets (custom/ overrides first)
  const used = [];
  for (const [attr, rel] of [...html.matchAll(/src="(assets\/[^"]+)"/g)]) {
    const { file, custom } = await resolveAsset(rel);
    if (custom) used.push(basename(file));
    const uri = await dataUri(file);
    html = html.replace(attr, () => `src="${uri}"`);
  }

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, html);
  const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
  console.log(`built ${OUT.replace(ROOT + '/', '')} (${kb} KB)${used.length ? ` using custom/: ${used.join(', ')}` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildOnce({ minify: !process.argv.includes('--no-minify') });
  if (process.argv.includes('--watch')) {
    let t = null;
    const again = () => { clearTimeout(t); t = setTimeout(() => buildOnce().catch((e) => console.error(e.message)), 100); };
    watch(SRC, { recursive: true }, again);
    if (existsSync(CUSTOM)) watch(CUSTOM, again);
    console.log('watching src/ and custom/ …');
  }
}
