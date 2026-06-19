import { defineConfig } from 'tsup';

/**
 * Bundle the workspace packages (@korttes/db, @korttes/shared) INTO the output
 * because they ship raw TypeScript (their package.json `main` points at
 * `src/*.ts`). Without this, `node dist/index.js` would try to import the TS
 * sources at runtime and crash. Real npm dependencies stay external and are
 * installed into node_modules in the Docker runtime stage.
 */
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  outDir: 'dist',
  target: 'es2022',
  platform: 'node',
  clean: true,
  noExternal: [/^@korttes\//],
});
