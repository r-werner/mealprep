/* MaasPrep Offline-First Service Worker (build b4f97ddb4585) */
const CACHE_NAME = 'maasprep-cache-b4f97ddb4585';
const PRECACHE_URLS = [
  "/mealprep/",
  "/mealprep/_expo/static/js/web/%5Bid%5D-3f25e18467fea5f546a684bbab0b4111.js",
  "/mealprep/_expo/static/js/web/%5Bid%5D-860b0c892e2cb77f7514c365153c8c1a.js",
  "/mealprep/_expo/static/js/web/__common-5949f3ac4ed2201302dbea0defb4e970.js",
  "/mealprep/_expo/static/js/web/__expo-metro-runtime-ed4c1cfa6193d76fc294130e42bd1916.js",
  "/mealprep/_expo/static/js/web/_layout-1554e68348978732178eec0316ee7250.js",
  "/mealprep/_expo/static/js/web/_layout-c6f2701d33e24e9381a399ecd37db196.js",
  "/mealprep/_expo/static/js/web/entry-d8c04f8d4bc78971632686832c6ea77f.js",
  "/mealprep/_expo/static/js/web/index-5dc77c8ae880e94d645e92176b069372.js",
  "/mealprep/_expo/static/js/web/nutrition-7d0ee3b70d24e6582831af5022675208.js",
  "/mealprep/_expo/static/js/web/pantry-e21eff82ea098166b6879ba9104a65ad.js",
  "/mealprep/_expo/static/js/web/recipes-325c21d18ea99be40f0f2bea9ab160fd.js",
  "/mealprep/_expo/static/js/web/shop-ed313877db0a94724d2ef8dc0df8a567.js",
  "/mealprep/assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf",
  "/mealprep/assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png",
  "/mealprep/assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png",
  "/mealprep/assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png",
  "/mealprep/assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png",
  "/mealprep/assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png",
  "/mealprep/assets/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png",
  "/mealprep/assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png",
  "/mealprep/assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png",
  "/mealprep/favicon.png",
  "/mealprep/icons/apple-touch-icon.png",
  "/mealprep/icons/icon-192.png",
  "/mealprep/icons/icon-512.png",
  "/mealprep/icons/icon-maskable-512.png",
  "/mealprep/index.html",
  "/mealprep/manifest.json"
];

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
            caches.open(CACHE_NAME).then((cache) => cache.put('/mealprep/index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match('/mealprep/index.html').then((r) => r || caches.match('/mealprep/'))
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
