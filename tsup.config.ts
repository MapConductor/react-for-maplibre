import { createRequire } from 'node:module';
import { defineConfig } from 'tsup';

// The version of the worker scripts/build-worker.mjs bundles, so the provider
// can say which one it fell back to when the installed worker cannot be loaded.
const require = createRequire(import.meta.url);
const { version } = require('maplibre-gl/package.json') as { version: string };

export default defineConfig({
  entry: ['src/index.ts', 'src/state.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  define: {
    __BUNDLED_MAPLIBRE_VERSION__: JSON.stringify(version),
  },
});
