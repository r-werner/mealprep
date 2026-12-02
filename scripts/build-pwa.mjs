import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/$/, '');

// 1. Ensure crisp PNG icons exist in public/
execSync('node scripts/generate-icons.mjs', { stdio: 'inherit' });

// 2. Clean dist & export static Expo single-page web app
fs.rmSync(DIST, { recursive: true, force: true });
execSync('npx expo export --platform web --output-dir dist', {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_BASE_URL: baseUrl },
});

// 3. Patch dist/index.html with full iOS/Android PWA metadata, responsive mobile framing & SW registration
const indexPath = path.join(DIST, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');

const pwaHeadTags = `
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
    <meta name="description" content="Budget-capped weekly meal-prep plans and offline supermarket shopping lists tailored to Albert Heijn, Lidl, Jumbo, and Aldi in Maastricht." />
    <meta name="theme-color" content="#1B5E3F" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="MaasPrep" />
    <meta name="mobile-web-app-capable" content="yes" />
    <link rel="manifest" href="${baseUrl}/manifest.json" />
    <link rel="icon" type="image/png" href="${baseUrl}/favicon.png" />
    <link rel="apple-touch-icon" href="${baseUrl}/icons/apple-touch-icon.png" />
    <style id="maasprep-pwa-frame">
      html, body {
        background-color: #EFECE4;
        overscroll-behavior-y: none;
        -webkit-tap-highlight-color: transparent;
      }
      @media (min-width: 560px) {
        body {
          display: flex;
          justify-content: center;
          background-color: #E7E3D8;
        }
        #root {
          max-width: 460px;
          box-shadow: 0 12px 48px rgba(22, 25, 23, 0.14);
          background-color: #F7F6F2;
        }
      }
    </style>
`;

const swRegisterScript = `
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('${baseUrl}/sw.js', { scope: '${baseUrl || '/'}${baseUrl ? '/' : ''}' }).catch(function () {});
        });
      }
    </script>
`;

// Replace default viewport tag & inject PWA head tags + SW registration
indexHtml = indexHtml
  .replace(/<meta name="viewport"[^>]*\/>/i, '')
  .replace(/<title>[^<]*<\/title>/i, '<title>MaasPrep — Maastricht Student Meal Prep</title>')
  .replace('</head>', `${pwaHeadTags}  </head>`)
  .replace('</body>', `${swRegisterScript}  </body>`);

fs.writeFileSync(indexPath, indexHtml);

// 4. Patch dist/manifest.json with exact baseUrl start_url & scope for root or subpath deploys
const manifestPath = path.join(DIST, 'manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.start_url = `${baseUrl}/`;
  manifest.scope = `${baseUrl}/`;
  manifest.icons = (manifest.icons ?? []).map((icon) => ({
    ...icon,
    src: `${baseUrl}/${String(icon.src).replace(/^\.\//, '')}`,
  }));
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

// 5. Collect core app files for fast offline precaching (JS bundles, HTML, manifest, icons, Ionicons font)
function walkFiles(dir, relPrefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rel));
    } else {
      results.push(rel);
    }
  }
  return results;
}

const allFiles = walkFiles(DIST).filter((f) => {
  if (f === 'sw.js' || f === 'metadata.json' || f === '.nojekyll' || f === '404.html') {
    return false;
  }
  // Skip unused icon font families so initial mobile precache stays fast (<2MB)
  if (f.endsWith('.ttf') && !f.includes('Ionicons')) {
    return false;
  }
  return true;
});

const hash = crypto
  .createHash('sha256')
  .update(allFiles.sort().join('\n'))
  .update(indexHtml)
  .digest('hex')
  .slice(0, 12);

const precacheUrls = [
  `${baseUrl}/`,
  ...allFiles.map((f) => encodeURI(`${baseUrl}/${f}`)),
];

// 6. Write resilient offline-first Service Worker
const swContent = `/* MaasPrep Offline-First Service Worker (build ${hash}) */
const CACHE_NAME = 'maasprep-cache-${hash}';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('${baseUrl}/index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match('${baseUrl}/index.html').then((r) => r || caches.match('${baseUrl}/'))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;

fs.writeFileSync(path.join(DIST, 'sw.js'), swContent);

// 7. GitHub Pages essentials (.nojekyll preserves _expo/, 404.html supports SPA routes)
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
fs.copyFileSync(indexPath, path.join(DIST, '404.html'));

console.log(
  `PWA built in dist/ (cache v${hash}, ${precacheUrls.length} precached offline assets, baseUrl="${baseUrl || '/'}")`,
);
