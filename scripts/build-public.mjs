// Copies only the files the public site serves into public/, Vercel's output directory.
// Everything else in the repo (src, api sources, node_modules, vendor, docs) stays unpublished.
import { cpSync, existsSync, rmSync } from 'node:fs';

const SERVED = ['index.html', 'build', 'assets', 'contractor'];

rmSync('public', { recursive: true, force: true });
for (const path of SERVED) {
  if (!existsSync(path)) throw new Error(`build-public: missing ${path}. Run npm run build first.`);
  cpSync(path, `public/${path}`, { recursive: true });
}
