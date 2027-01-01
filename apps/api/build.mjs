import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const here = import.meta.dirname;
const out = join(here, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'dictionaries'), { recursive: true });
await build({
  entryPoints: {
    server: join(here, 'src/server.ts'),
    'make-admin': join(here, '../../database/src/cli/make-admin.ts'),
  },
  outdir: out,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  // Native module; installed next to the bundle in the Docker image.
  external: ['@node-rs/argon2', 'pg-native'],
  banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" },
});
const content = createRequire(join(here, '../../packages/game-content/package.json'));
const from = (pkg, file) => join(dirname(content.resolve(pkg)), file);
copyFileSync(from('word-list', 'words.txt'), join(out, 'dictionaries/words.en.txt'));
copyFileSync(from('dictionary-fa', 'index.dic'), join(out, 'dictionaries/words.fa.dic'));
copyFileSync(from('dictionary-fa', 'license'), join(out, 'dictionaries/words.fa.LICENSE'));
cpSync(join(here, '../../database/migrations'), join(out, 'migrations'), { recursive: true });
console.log('API bundle written to', out);
