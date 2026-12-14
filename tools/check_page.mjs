// Serves the built page in dist/ with `vite preview` on a free local port, then fetches what a
// visitor's browser would: the page, every script and style it links, and every sky image the
// built code names. Fails on any answer that is not 200, an empty body, or a body of the wrong
// kind (a preview server answers a missing file with the page itself, so a 200 alone proves
// nothing). The server is stopped on every way out, an interrupt included.
//
// Run it after `npm run build`; `make web` does both.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const KINDS = { '.js': 'javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };

function fail(message) {
  console.error(`check_page: ${message}`);
  process.exit(1);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function get(base, path) {
  const answer = await fetch(new URL(path, base));
  const body = Buffer.from(await answer.arrayBuffer());
  return { status: answer.status, kind: answer.headers.get('content-type') ?? '', body };
}

// Nothing is fetched until vite itself says it is serving on our port, so an answer can only come
// from it (with --strictPort it exits rather than take another port).
function listening(server, port) {
  return new Promise((resolve) => {
    let said = '';
    const timer = setTimeout(() => fail('the preview server never said it was listening'), 20000);
    server.stdout.on('data', (chunk) => {
      // Colours split the address (CI turns them on), so they are taken out before it is looked for.
      said += String(chunk).replace(/\x1b\[[0-9;]*m/g, '');
      if (said.includes(`:${port}/`)) {
        clearTimeout(timer);
        server.stdout.resume();
        resolve();
      }
    });
    server.once('exit', () => fail(`the preview server stopped before it was listening (${server.exitCode ?? server.signalCode})`));
  });
}

async function waitFor(base, server) {
  for (let tries = 0; tries < 40; tries += 1) {
    alive(server);
    try {
      return await get(base, './');
    } catch {
      await new Promise((wake) => setTimeout(wake, 250));
    }
  }
  fail('the preview server never answered');
}

// The answers must come from our own vite: if it exited (say, another program took the port first),
// whatever answered was not it.
function alive(server) {
  if (server.exitCode !== null || server.signalCode !== null) {
    fail(`the preview server stopped (${server.exitCode ?? server.signalCode})`);
  }
}

function expectFile(path, got) {
  if (got.status !== 200) fail(`${path} answered ${got.status}`);
  if (got.body.length === 0) fail(`${path} is empty`);
  const bare = path.split(/[?#]/)[0];
  const want = KINDS[bare.slice(bare.lastIndexOf('.'))];
  if (want && !got.kind.includes(want)) fail(`${path} came back as ${got.kind || 'nothing'}, not ${want}`);
  if (want === 'image/jpeg' && !(got.body[0] === 0xff && got.body[1] === 0xd8 && got.body[2] === 0xff)) {
    fail(`${path} is not a JPEG`);
  }
}

if (!existsSync(join(root, 'dist', 'index.html'))) fail('dist/index.html is missing: run npm run build first');

const port = await freePort();
const base = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: root,
  env: { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'FORCE_COLOR')), NO_COLOR: '1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stop = () => {
  if (server.exitCode === null) server.kill('SIGTERM');
};
process.on('exit', stop);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => process.exit(1));
}

await listening(server, port);
const page = await waitFor(base, server);
expectFile('index.html', page);
if (!page.kind.includes('text/html')) fail(`the page came back as ${page.kind}`);
const html = page.body.toString('utf8');

const linked = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
if (!linked.some((path) => path.endsWith('.js'))) fail('the page links no script');
let code = html;
for (const path of linked) {
  const got = await get(base, path);
  expectFile(path, got);
  if (path.endsWith('.js')) code += got.body.toString('utf8');
}

const skies = [...new Set(code.match(/sky-[\w-]+\.jpg/g) ?? [])];
if (skies.length === 0) fail('the built code names no sky image');
for (const sky of skies) expectFile(sky, await get(base, `./${sky}`));

alive(server);
console.log(`check_page: the page, ${linked.length} linked file(s) and ${skies.length} sky image(s) (${skies.join(', ')}) answer`);
process.exit(0);
