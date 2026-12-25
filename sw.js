/**
 * everyday. — sw.js (service worker)
 * Menyimpan salinan aplikasi di HP supaya cepat dibuka dan tetap
 * bisa dibuka tanpa internet. Saat mengunggah versi baru, ganti
 * CACHE di bawah (misalnya v1 menjadi v2).
 */
const CACHE = 'everyday-v10';
const FILES = ['./', 'index.html', 'styles.css', 'hash.js', 'parser.js', 'money.js', 'foods.js', 'foods-db.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', "icons/ec-ac.png","icons/ec-agenda-keluarga.png","icons/ec-air.png","icons/ec-anggaran-perjalanan.png","icons/ec-annual-review.png","icons/ec-aspek-foundation.png","icons/ec-aspek-living-well.png","icons/ec-aspek-planning.png","icons/ec-aspek-story.png","icons/ec-asuransi.png","icons/ec-beranda.png","icons/ec-berdua.png","icons/ec-dana-darurat.png","icons/ec-dapur.png","icons/ec-data-bersama.png","icons/ec-ewallet.png","icons/ec-exercise.png","icons/ec-family-goals.png","icons/ec-filter-air.png","icons/ec-grocery.png","icons/ec-habit.png","icons/ec-hiburan.png","icons/ec-home-maintenance.png","icons/ec-impian.png","icons/ec-insight.png","icons/ec-internet.png","icons/ec-itinerary.png","icons/ec-iuran.png","icons/ec-jatuh-tempo.png","icons/ec-jurnal-pribadi.png","icons/ec-kalender-bersama.png","icons/ec-kalender.png","icons/ec-kebutuhan-diri.png","icons/ec-kenangan.png","icons/ec-lainnya.png","icons/ec-langganan.png","icons/ec-laporan.png","icons/ec-listrik.png","icons/ec-lunas.png","icons/ec-makan.png","icons/ec-meal-journal.png","icons/ec-meal-planner.png","icons/ec-my-today.png","icons/ec-ngobrol.png","icons/ec-packing.png","icons/ec-pengaturan.png","icons/ec-pengingat.png","icons/ec-privasi.png","icons/ec-profil.png","icons/ec-pulsa.png","icons/ec-rekening.png","icons/ec-rumah.png","icons/ec-sekolah.png","icons/ec-servis-mobil.png","icons/ec-smart-assistant.png","icons/ec-spp.png","icons/ec-tabungan-anak.png","icons/ec-todo.png","icons/ec-transport.png","icons/ec-travel.png","icons/ec-tunai.png"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;   // data ke Google selalu lewat internet
  // Ambil versi terbaru dulu; kalau tidak ada internet, pakai salinan di HP.
  e.respondWith(fetch(req).then((res) => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
