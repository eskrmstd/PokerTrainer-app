/* Manifest version: D+5ve3qc */
// Caution! Be sure you understand the caveats before publishing an application with
// offline support. See https://aka.ms/blazor-offline-considerations

self.importScripts('./service-worker-assets.js');
self.addEventListener('install', event => event.waitUntil(onInstall(event)));
self.addEventListener('activate', event => event.waitUntil(onActivate(event)));
self.addEventListener('fetch', event => event.respondWith(onFetch(event)));

// The service worker file is in the base folder of the app, so its own address gives the base path:
// "/" on a local server, "/<repository>/" on GitHub Pages (Tools/pages.py).
const baseUrl = new URL('./', self.location.href);

// All the GitHub Pages sites of one account have the same origin, and thus the same caches. The template
// name "offline-cache-" let each Blazor app on the origin delete the caches of the other apps when it
// became active. The base path in the name keeps the caches of each app apart. A URL path has no space,
// so the space after the path ends it: "/" does not match "/other/".
const cacheNamePrefix = `offline-cache ${baseUrl.pathname} `;
const cacheName = `${cacheNamePrefix}${self.assetsManifest.version}`;

// The version 0.1 of the app used the template name. Such a cache is an old cache of this app only if it has
// the index.html of this app, so the caches of the other apps of the origin stay.
const templateCacheNamePrefix = 'offline-cache-';
const offlineAssetsInclude = [ /\.dll$/, /\.pdb$/, /\.wasm/, /\.html/, /\.js$/, /\.json$/, /\.css$/, /\.woff$/, /\.png$/, /\.jpe?g$/, /\.gif$/, /\.ico$/, /\.svg$/, /\.blat$/, /\.dat$/, /\.webmanifest$/ ];
const offlineAssetsExclude = [ /^service-worker\.js$/ ];
const manifestUrlList = self.assetsManifest.assets.map(asset => new URL(asset.url, baseUrl).href);

async function onInstall(event) {
    console.info('Service worker: Install');

    // Fetch and cache all matching items from the assets manifest
    const assetsRequests = self.assetsManifest.assets
        .filter(asset => offlineAssetsInclude.some(pattern => pattern.test(asset.url)))
        .filter(asset => !offlineAssetsExclude.some(pattern => pattern.test(asset.url)))
        .map(asset => new Request(asset.url, { integrity: asset.hash, cache: 'no-cache' }));
    await caches.open(cacheName).then(cache => cache.addAll(assetsRequests));
}

async function onActivate(event) {
    console.info('Service worker: Activate');

    // Delete unused caches
    const cacheKeys = await caches.keys();
    await Promise.all(cacheKeys
        .filter(key => key.startsWith(cacheNamePrefix) && key !== cacheName)
        .map(key => caches.delete(key)));
    await deleteTemplateCaches(cacheKeys);
}

async function deleteTemplateCaches(cacheKeys) {
    const indexUrl = new URL('index.html', baseUrl).href;
    for (const key of cacheKeys.filter(key => key.startsWith(templateCacheNamePrefix))) {
        const cache = await caches.open(key);
        if (await cache.match(indexUrl)) {
            await caches.delete(key);
        }
    }
}

async function onFetch(event) {
    let cachedResponse = null;
    if (event.request.method === 'GET') {
        // For all navigation requests, try to serve index.html from cache,
        // unless that request is for an offline resource.
        // If you need some URLs to be server-rendered, edit the following check to exclude those URLs
        const shouldServeIndexHtml = event.request.mode === 'navigate'
            && !manifestUrlList.some(url => url === event.request.url);

        const request = shouldServeIndexHtml ? 'index.html' : event.request;
        const cache = await caches.open(cacheName);
        cachedResponse = await cache.match(request);
    }

    return cachedResponse || fetch(event.request);
}
