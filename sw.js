// Change the release when any shipped resource changes. An entire release installs or none does.
const RELEASE = "1.28.0";
const scope = new URL(self.registration.scope);
const prefix = "ninda-do:shell:" + encodeURIComponent(scope.pathname) + ":";
const cacheName = prefix + RELEASE;
const assets = [
  "assets/enemies/kamifubuki.webp", "assets/enemies/kanji-daimaou.webp", "assets/enemies/karakuri-fude.webp",
  "assets/enemies/keiko-dummy.webp", "assets/enemies/kuro-byobu.webp", "assets/enemies/oo-suzuri.webp",
  "assets/enemies/shikkoku-tengu.webp", "assets/enemies/sumi-kozo.webp", "assets/enemies/yoto-kagura.webp",
  "index.html", "poster.html", "style.css", "tomoshibi.css", "dojo-design.css", "kanji-battle.css", "game-preview.css", "reward-celebration.css", "data/game-preview-data.js", "js/game-preview-manager.js", "favicon.svg", "manifest.webmanifest",
  "icons/ninda-192.png", "icons/ninda-512.png", "media/kanji-hero.webm", "media/kanji-hero.mp4", "media/kanji-hero-poster.webp", "icons/ninda-180.png",
  ...["finger", "romaji", "jutsu", "nickname", "curriculum", "rank", "learning", "game", "garden", "kanji-battle", "literature"]
    .map(name => "data/" + name + "-data.js"),
  ...["nyumon-words", ...Array.from({length: 10}, (_, i) => "kyu" + (i + 1) + "-words"), "dan-words", "dan-sentences",
    "michi-genin", "michi-chunin", "michi-jonin", "michi-tokujonin", "michi-kage", "kanji-yomi"].map(name => "data/words/" + name + ".js"),
  ...["svg-icons", "village-art", "save-manager", "audio-manager", "input-engine", "metrics-engine", "guide-renderer",
    "reward-celebration", "training-manager", "tomoshibi", "exam-manager", "achievement-manager", "collection-renderer", "literature-manager",
    "learning-manager", "courier-lantern", "ninja-game-manager", "kanji-battle-words", "kanji-battle-engine", "kanji-battle-view", "kanji-battle-manager", "garden-renderer", "main", "pwa"].map(name => "js/" + name + ".js")
].map(file => new URL(file, scope).href);
const known = new Set(assets);
const shellRequest = url => new Request(url, {cache: "reload", credentials: "same-origin", redirect: "error"});

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets.map(shellRequest))));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
// Media decoders request byte ranges, including when offline. Cache only full files.
async function mediaResponse(response, range) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return response;
  const body = await response.blob();
  const size = body.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end) return new Response(null, {status:416, headers:{"Content-Range":"bytes */" + size}});
  return new Response(body.slice(start, end + 1, body.type), {status:206, headers:{
    "Content-Type": body.type, "Accept-Ranges":"bytes", "Content-Length": String(end - start + 1),
    "Content-Range": "bytes " + start + "-" + end + "/" + size
  }});
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Only known public files are served. Query strings on launch/print links are not cache keys.
  let key = url.origin + url.pathname;
  if (request.mode === "navigate" && key === scope.href) key = new URL("index.html", scope).href;
  if (!known.has(key) || (url.search && request.mode !== "navigate")) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let hit = await cache.match(key);
    if (!hit) {
      await cache.add(shellRequest(key));
      hit = await cache.match(key);
    }
    if (!hit) return Response.error();
    const range = request.headers.get("range");
    return range && /\.(webm|mp4)$/.test(key) ? mediaResponse(hit, range) : hit;
  })());
});
