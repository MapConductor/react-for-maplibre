import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/state.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
});
