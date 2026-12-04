import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'tsup';

// Which worker the provider registers. The installed maplibre-gl's own worker
// is the only one guaranteed to match the main thread, so a candidate is taken
// only when it really serves that script: not an HTML fallback page, and not
// the stub with its bare import left unresolved by a production build.
mkdirSync(new URL('../build/', import.meta.url), { recursive: true });
const outDir = mkdtempSync(
  new URL('../build/worker-bootstrap-tests-', import.meta.url),
);
after(() => rmSync(outDir, { recursive: true, force: true }));
await build({
  entry: { boot: 'src/workerBootstrap.ts' },
  outDir, format: ['esm'], platform: 'node', splitting: false,
  dts: false, sourcemap: false, config: false, silent: true,
  external: ['maplibre-gl'],
  define: { __BUNDLED_MAPLIBRE_VERSION__: '"0.0.0"' },
});
const { isWorkerScript, pickWorkerUrl } = await import(
  pathToFileURL(resolve(outDir, 'boot.mjs'))
);

const serve = (body, type = 'text/javascript', status = 200) => async () =>
  new Response(body, { status, headers: { 'content-type': type } });

test('the worker script itself is readable', async () => {
  const fetch = serve('var e=Object.create;self.onmessage=()=>{};');
  assert.equal(await isWorkerScript('/w.mjs', fetch), true);
});

test('a dev server import rewritten to a path is readable', async () => {
  const fetch = serve(
    'import "/node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?v=1";',
  );
  assert.equal(await isWorkerScript('/stub.mjs', fetch), true);
});

test('the stub copied as is, with its bare import, is not', async () => {
  const fetch = serve("import 'maplibre-gl/dist/maplibre-gl-worker.mjs';\n");
  assert.equal(await isWorkerScript('/stub.mjs', fetch), false);
});

test('an HTML fallback page and a 404 are not', async () => {
  assert.equal(
    await isWorkerScript('/x.mjs', serve('<!doctype html>', 'text/html')),
    false,
  );
  assert.equal(
    await isWorkerScript('/x.mjs', serve('', 'text/javascript', 404)),
    false,
  );
  const failing = async () => { throw new TypeError('network'); };
  assert.equal(await isWorkerScript('/x.mjs', failing), false);
});

test('the first readable candidate wins, in order', async () => {
  const readable = new Set(['b', 'c']);
  const picked = await pickWorkerUrl(
    [() => 'a', () => { throw new Error('no import.meta'); }, () => 'b',
      () => 'c'],
    async (url) => readable.has(url),
  );
  assert.equal(picked, 'b');
});

test('none readable gives null', async () => {
  assert.equal(await pickWorkerUrl([() => 'a'], async () => false), null);
});
