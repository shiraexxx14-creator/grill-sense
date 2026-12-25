// 一度開けば圏外でも使えるように保存する。ファイルを更新したら VERSION を変える。
const VERSION = 'grill-sense-1';
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const RAW = 'https://raw.githubusercontent.com/TaiweiCiou1102/YakinikuAI/f7bf47c1283e6680f514b7ca9fcd1446355c3e39/';
const SHELL = ['./', 'style.css', 'parts.js', 'app.js', 'backend_browser.js', 'camera.js', 'mobile.js',
  'ai-worker.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const BIG = [RAW + 'best.onnx', RAW + 'source/test2.jpg', ORT + 'ort.wasm.min.js',
  ORT + 'ort-wasm-simd-threaded.mjs', ORT + 'ort-wasm-simd-threaded.wasm'];

addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll([...SHELL, ...BIG])).then(() => skipWaiting()));
});
addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('grill-sense-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => clients.claim()));
});
addEventListener('fetch', e => {
  const {request} = e, url = new URL(request.url);
  if (request.method !== 'GET' || (url.origin !== location.origin && !request.url.startsWith(ORT) && !request.url.startsWith(RAW))) return;
  const big = url.origin !== location.origin;
  // AI本体は保存済みを優先。画面のファイルは最新を優先し、圏外なら保存済みを使う。
  e.respondWith((async () => {
    const saved = () => caches.match(request, {ignoreSearch: true, ignoreVary: true});
    if (big) return (await saved()) || fetch(request);
    try { return await fetch(request); }
    catch { return (await saved()) || Response.error(); }
  })());
});
