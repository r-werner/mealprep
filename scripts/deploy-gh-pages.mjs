import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL ?? '/mealprep';

// 1. Build subpath-configured offline PWA into dist/
console.log(`Building MaasPrep PWA with baseUrl="${BASE_URL}"...`);
execSync('node scripts/build-pwa.mjs', {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_BASE_URL: BASE_URL },
});

// 2. Push dist/ to an orphan gh-pages branch cleanly via temporary directory
const originUrl = execSync('git remote get-url origin', { encoding: 'utf8' }).trim();
const userName = execSync('git config user.name', { encoding: 'utf8' }).trim() || 'MaasPrep Deploy';
const userEmail =
  execSync('git config user.email', { encoding: 'utf8' }).trim() ||
  'noreply@users.noreply.github.com';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maasprep-gh-pages-'));
try {
  fs.cpSync(DIST, tmpDir, { recursive: true });
  const run = (cmd) => execSync(cmd, { cwd: tmpDir, stdio: 'inherit' });

  run('git init -b gh-pages');
  run(`git config user.name ${JSON.stringify(userName)}`);
  run(`git config user.email ${JSON.stringify(userEmail)}`);
  run('git add -A');
  run(`git commit -m "Deploy MaasPrep PWA (${new Date().toISOString().slice(0, 16)})"`);
  run(`git remote add origin ${JSON.stringify(originUrl)}`);
  run('git push -f origin gh-pages');
  console.log('Published dist/ to origin/gh-pages!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
