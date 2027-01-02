/**
 * ============================================================
 *  everyday. — app.js  (versi 1.7.0, beranda dengan menu cepat, Semua menu, Tagihan)
 *  Our Life, Our Plans, Our Journey.
 *  Beranda, The Foundation (Keuangan, kalender bersama,
 *  to-do, tanggal penting, notes penting, akun).
 * ============================================================
 */
(function () {
  'use strict';
  const VERSION = '1.8.8';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ============ 1. PENYIMPANAN DI HP ============ */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ed_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ed_' + k, JSON.stringify(v)); } catch (e) { toast('Penyimpanan HP penuh.'); } },
    del(k) { localStorage.removeItem('ed_' + k); }
  };
  const TABLES = ['tx', 'bills', 'specials', 'agenda', 'todos', 'dates', 'notes', 'meals', 'trips', 'itin', 'pack', 'maint', 'plan', 'grocery', 'exercise', 'habits', 'habitlog', 'goals', 'saves', 'memories', 'settings'];
  const S = {
    cfg: store.get('cfg', null),          // { mode:'sheet'|'local', api, token, user, pinHash }
    data: Object.assign(emptyData(), store.get('data', null) || {}),
    queue: store.get('queue', []),
    hide: store.get('hide', false),
    unlocked: false, syncing: false, lastSync: store.get('lastSync', ''), syncErr: '',
    month: '', calSel: '', calMonth: '', todoFilter: 'Semua', noteFilter: 'Semua', finWho: 'Semua', mealDay: ''
  };
  // Nama keluarga diisi saat pertama kali menyambungkan, disimpan di Sheet, tidak ditulis di kode.
  function fam() {
    const r = (S.data.settings || []).find((x) => x.id === 'family' && !x.deleted);
    const f = r || (S.cfg && S.cfg.fam) || {};
    const kids = Array.isArray(f.kids) ? f.kids : String(f.kids || '').split(',').map((x) => x.trim()).filter(Boolean);
    return { A: f.A || 'Saya', B: f.A ? String(f.B || '').trim() : 'Pasangan', kids: kids };
  }
  // Versi 1.8.3: nama pasangan opsional, untuk yang memakai everyday. sendiri. Pasangan bisa ditambah nanti di Pengaturan.
  const duo = () => !!fam().B;
  const adults = () => [fam().A, fam().B].filter(Boolean);
  const famName = () => duo() ? fam().A + ' dan ' + fam().B : fam().A;
  const DW = () => duo() ? 'Rekening bersama' : 'Rekening';
  const wal = (w) => (!duo() && w === 'Rekening bersama') ? 'Rekening' : w;
  const berdua = (yes, no) => duo() ? yes : (no || '');
  function role(w) { const f = fam(); return w === f.A ? 'A' : f.B && w === f.B ? 'B' : w === 'Berdua' ? 'Both' : 'K'; }
  function emptyData() { const d = {}; TABLES.forEach((t) => { d[t] = []; }); return d; }
  function persist() { store.set('data', S.data); store.set('queue', S.queue); }

  /* ============ 2. TANGGAL DAN ANGKA ============ */
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const todayStr = () => ymd(new Date());
  const toDate = (s) => { const p = String(s || '').slice(0, 10).split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); };
  const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
  const ym = (s) => String(s).slice(0, 7);
  const monthName = (m) => { const [y, mo] = m.split('-').map(Number); return BULAN[mo - 1] + ' ' + y; };
  const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); };
  const fmtLong = (s) => { const d = toDate(s); return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); };
  const fmtMid = (s) => { const d = toDate(s); return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()]; };
  const fmtShort = (s) => { const d = toDate(s); return d.getDate() + ' ' + BULAN[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
  const nowIso = () => new Date().toISOString();
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[^\d-]/g, '')); return isFinite(n) ? n : 0; };
  const rupiah = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const money = (n) => S.hide ? '<span class="money">Rp•••••</span>' : '<span class="money">' + rupiah(n) + '</span>';
  const relDay = (n) => n === 0 ? 'hari ini' : n === 1 ? 'besok' : n === -1 ? 'kemarin' : n > 0 ? n + ' hari lagi' : 'lewat ' + (-n) + ' hari';

  /* ============ 3. DAFTAR TETAP ============ */
  const CATS = [
    ['Dapur', 'dapur'], ['Makan', 'makan'], ['Listrik', 'listrik'], ['Air', 'air'], ['Internet', 'internet'], ['Pulsa', 'pulsa'],
    ['Sekolah', 'sekolah'], ['Transport', 'transport'], ['Hiburan', 'hiburan'], ['Subscription', 'langganan'], ['Rumah', 'rumah'],
    ['Kebutuhan diri', 'kebutuhan-diri'], ['Asuransi', 'asuransi'], ['Installment', 'iuran'], ['Perawatan mobil', 'servis-mobil'], ['Liburan', 'travel'], ['Lainnya', 'lainnya']
  ];
  const catIcon = (c) => (CATS.find((x) => x[0] === c) || CATS[CATS.length - 1])[1];
  const WHO = () => duo() ? [fam().A, fam().B, 'Berdua'] : [fam().A];
  const WALLETS = () => duo() ? ['Rekening bersama', 'Rekening ' + fam().A, 'Rekening ' + fam().B, 'Dompet digital', 'Tunai', 'Kartu kredit'] : ['Rekening', 'Dompet digital', 'Tunai', 'Kartu kredit'];
  const AG_WHO = () => WHO().concat(fam().kids);
  const AG_CATS = ['Keluarga', 'Sekolah', 'Keluarga besar', 'Pekerjaan', 'Pribadi', 'Lainnya'];
  const FAM_CATS = ['Keluarga', 'Sekolah', 'Keluarga besar'];
  const DRESS = ['Batik', 'Pakaian sipil lengkap', 'Formal', 'Smart casual', 'Seragam', 'Bebas', 'Lainnya'];
  const DRESS_MAP = { Batik: 'Batik', PSL: 'Pakaian sipil lengkap', Formal: 'Formal', SmartCasual: 'Smart casual', Uniform: 'Seragam', Free: 'Bebas', Other: 'Lainnya' };
  const AG_STATUS = ['Terjadwal', 'Selesai', 'Ditunda', 'Batal'];
  const REPEAT = ['Tidak', 'Setiap minggu', 'Setiap bulan', 'Setiap tahun'];
  const REMIND = ['Tidak ada', '30 menit sebelumnya', '1 jam sebelumnya', '1 hari sebelumnya', '3 hari sebelumnya'];
  const TODO_CATS = ['Rumah', 'Anak', 'Belanja', 'Lainnya'];
  const DATE_KINDS = ['Ulang tahun', 'Ulang tahun pernikahan', 'Peringatan', 'Lainnya'];
  const NOTE_CATS = ['Dokumen', 'Tagihan', 'Asuransi', 'Kendaraan', 'Lainnya'];
  const NOTE_ICON = { Dokumen: 'kebutuhan-diri', Tagihan: 'listrik', Asuransi: 'asuransi', Kendaraan: 'servis-mobil', Lainnya: 'rekening' };
  const SLOTS = ['Sarapan', 'Makan siang', 'Makan malam', 'Camilan'];
  const SLOT_ICON = { Sarapan: 'my-today', 'Makan siang': 'makan', 'Makan malam': 'meal-planner', Camilan: 'grocery' };
  const GROUP_WB = { pokok: 'Makanan pokok', lauk: 'Lauk', sayur: 'Sayuran', buah: 'Buah-buahan', hidangan: 'Hidangan', jajan: 'Jajanan', minum: 'Minuman' };
  const fullWords = (s) => String(s || '').replace(/\bsdm\b/gi, 'sendok makan').replace(/\bsdt\b/gi, 'sendok teh').replace(/(\d)\s?ml\b/gi, '$1 mililiter').replace(/(\d)\s?g\b/g, '$1 gram').replace(/\bSKM\b/g, 'susu kental manis');
  // Makanan: hidangan sehari-hari dengan porsi umum, lalu Everyday Food Master Database (per 100 gram).
  const r1 = (x) => Math.round(x * 10) / 10;
  const FOODS = (window.WB_FOODS || []).map((f) => {
    const g = f.grams || 100;
    return { id: 'WB-' + f.id, name: fullWords(f.id_name), keys: (f.id_name + '|' + f.keys + '|' + f.en_name).toLowerCase(), cat: GROUP_WB[f.group] || 'Hidangan', id100: true,
      k100: f.kcal / g * 100, p100: f.protein / g * 100, c100: f.carbs / g * 100, f100: f.fat / g * 100, opts: [{ label: fullWords(f.id_portion), g: g }], wb: true };
  }).concat((window.ED_FOODDB || []).filter((r) => !r[8]).map((r) => {
    const opts = [{ label: r[10] && r[10] !== '100 gram' ? fullWords(r[10]) : '100 gram', g: r[11] || 100 }];
    (r[12] || []).forEach((o) => { const lb = fullWords(o[0]); if (!opts.some((x) => x.label === lb)) opts.push({ label: lb, g: o[1] }); });
    if (!opts.some((x) => x.label === '100 gram')) opts.push({ label: '100 gram', g: 100 });
    return { id: r[0], name: fullWords(r[1]), keys: (r[1] + '|' + r[7] + '|' + r[2]).toLowerCase(), cat: r[2], id100: !!r[9], k100: r[3], p100: r[4] || 0, c100: r[5] || 0, f100: r[6] || 0, opts: opts };
  }));
  function findFoods(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length || q.length < 2) return [];
    const hits = FOODS.filter((f) => words.every((w) => f.keys.indexOf(w) >= 0));
    const score = (f) => (f.name.toLowerCase().startsWith(words[0]) ? 0 : 2) + (f.wb ? 0 : 1) + (f.id100 ? 0 : 2);
    return hits.sort((a, b) => score(a) - score(b) || a.name.length - b.name.length).slice(0, 12);
  }
  function slotNow() { const h = new Date().getHours(); return h < 10 ? 'Sarapan' : h < 15 ? 'Makan siang' : h < 18 ? 'Camilan' : 'Makan malam'; }
  const COLOR = { A: '#E37FA3', B: '#4F7BE6', Both: '#5B63E6', K: '#8F7CF0', penting: '#A8406A', tagihan: '#8F9DF2', trip: '#5FB3A1' };

  /* ============ 4. TAMPILAN KECIL ============ */
  function icon(name, size, opt) {
    opt = opt || {};
    const tile = opt.tile !== false && opt.tile !== undefined ? true : !!opt.tile;
    const g = tile ? Math.round(size * 0.86) : size;
    return '<span class="ic' + (tile ? ' tile' : '') + (opt.dim ? ' dim' : '') + '" style="width:' + size + 'px;height:' + size + 'px"><img src="icons/ec-' + name + '.png" alt="" width="' + g + '" height="' + g + '" loading="lazy"></span>';
  }
  const tic = (name, size) => icon(name, size || 42, { tile: true });
  function h2(t, ic, right) {
    return '<div class="h2"><div class="l">' + (ic ? icon(ic, 34) : '') + '<h2>' + esc(t) + '</h2></div>' + (right ? '<div class="r">' + right + '</div>' : '') + '</div>';
  }
  function row(ic, title, meta, right, act, attrs) {
    const tag = act ? 'button' : 'div';
    return '<' + tag + ' class="row"' + (act ? ' data-act="' + act + '"' : '') + (attrs || '') + '>' + tic(ic) + '<span class="t"><b>' + esc(title) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</span>' + (right ? '<span class="amt">' + right + '</span>' : '') + '</' + tag + '>';
  }
  const who = (w) => '<span class="who ' + role(w) + '">' + esc(w) + '</span>';
  function bar(label, val, pct, cls) {
    return '<div class="bar"><div class="bl"><span>' + esc(label) + '</span><span>' + val + '</span></div><div class="tr"><i class="' + (cls || '') + '" style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div></div>';
  }
  const chips = (items, on, act) => '<div class="chips">' + items.map((t) => '<button class="chip' + (t === on ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>';
  const SHARE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"></path><path d="M12 3v12"></path><path d="M7 8l5-5 5 5"></path></svg>';
  const shareBtn = (act, label, attrs, sm) => '<button class="share' + (sm ? ' sm' : '') + '" data-act="' + act + '"' + (attrs || '') + '>' + SHARE_SVG + esc(label || 'Bagikan ke WhatsApp') + '</button>';
  const BACK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg>';
  const PLUS = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>';
  const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10"></path></svg>';
  const EYE = (off) => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>' + (off ? '<path d="M4 4l16 16"></path>' : '') + '</svg>';
  const GEAR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"></path></svg>';

  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

  /* ============ 5. DATA: SIMPAN, HAPUS, SINKRON ============ */
  const list = (t) => (S.data[t] || []).filter((r) => r && !r.deleted && r.deleted !== 'TRUE');
  const byId = (t, id) => (S.data[t] || []).find((r) => r.id === id);
  function save(table, obj) {
    obj.updatedAt = nowIso(); obj.updatedBy = S.cfg && S.cfg.user || '';
    const arr = S.data[table]; const i = arr.findIndex((r) => r.id === obj.id);
    if (i >= 0) arr[i] = obj; else arr.push(obj);
    S.queue = S.queue.filter((q) => !(q.table === table && q.row.id === obj.id));
    S.queue.push({ table: table, row: obj });
    persist(); render(); syncSoon();
    return obj;
  }
  function removeRow(table, id) { const r = byId(table, id); if (r) save(table, Object.assign({}, r, { deleted: true })); }
  function setting(id, d) { const r = byId('settings', id); return r && !r.deleted ? r : d; }

  let syncTimer;
  function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1200); }
  async function api(action, data) {
    let res;
    try {
      res = await fetch(S.cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action, token: S.cfg.token }, data || {})), redirect: 'follow' });
    } catch (e) { const er = new Error('Tidak ada sambungan internet.'); er.code = 'NETWORK'; throw er; }
    let json; try { json = await res.json(); } catch (e) { const er = new Error('Jawaban dari Sheet tidak terbaca. Cek lagi URL aplikasi web.'); er.code = 'BAD'; throw er; }
    if (!json.ok) { const er = new Error(json.message || json.error); er.code = json.error; throw er; }
    return json;
  }
  async function sync(manual) {
    if (!S.cfg || S.cfg.mode !== 'sheet' || S.syncing) { if (manual && S.cfg && S.cfg.mode === 'local') toast('Mode HP saja, tidak ada Sheet.'); return; }
    S.syncing = true; paintSync();
    const sent = S.queue.slice();
    try {
      const res = await api('sync', { rows: sent });
      const missing = TABLES.filter((t) => !res.data || !Array.isArray(res.data[t]));
      // Code.gs lama belum kenal tabel baru: simpan dulu di HP, kirim lagi setelah Code.gs diperbarui.
      S.queue = S.queue.filter((q) => sent.indexOf(q) < 0 || missing.indexOf(q.table) >= 0);
      store.set('oldSheet', missing.length > 0);
      TABLES.forEach((t) => {
        const map = {};
        (S.data[t] || []).forEach((r) => { map[r.id] = r; });
        if (missing.indexOf(t) >= 0) return;
        (res.data[t] || []).forEach((r) => {
          if (r.amount !== undefined) r.amount = num(r.amount);
          const mine = map[r.id];
          const pending = S.queue.some((q) => q.table === t && q.row.id === r.id);
          if (!mine || (!pending && String(r.updatedAt) >= String(mine.updatedAt || ''))) map[r.id] = r;
        });
        S.data[t] = Object.values(map);
      });
      S.lastSync = nowIso(); S.syncErr = ''; store.set('lastSync', S.lastSync); store.set('calAt', res.calendarAt || '');
      persist(); renameCats();
      if (manual) toast('Data sudah sama dengan Sheet bersama.');
    } catch (e) {
      S.syncErr = e.message;
      if (e.code === 'BAD_CODE') toast('Kode rumah ditolak Sheet. Samakan kode di Pengaturan dengan KODE_RUMAH di Code.gs.');
      else if (manual) toast(e.message);
    }
    S.syncing = false; render();
  }
  function paintSync() { const d = $('#syncdot'); if (d) d.className = 'sync-dot' + (S.syncing ? ' busy' : '') + (S.syncErr ? ' off' : ''); }

  /* ============ 6. HITUNGAN ============ */
  function txMonth(m, whoF) { return list('tx').filter((t) => ym(t.date) === m && (!whoF || whoF === 'Semua' || t.who === whoF)); }
  const sum = (arr) => arr.reduce((a, t) => a + num(t.amount), 0);
  function budget() { return num(setting('budget', { amount: 0 }).amount); }
  // Versi 1.7.7: kategori Langganan berganti nama menjadi Subscription. Catatan lama ikut dipindah.
  // Versi 1.8.1: kategori Iuran diganti Installment untuk cicilan. Iuran biasa, misalnya iuran RT atau tahunan, pindah ke Lainnya.
  const CAT_RENAME = { Langganan: 'Subscription', Iuran: 'Installment' };
  const CICILAN = /(cicil|angsur|installment|kpr|kredit|kartu kredit|paylater|pay later|kredivo|akulaku|home credit|indodana|atome|leasing|adira|\bfif\b|\bbfi\b|wom finance|mandiri tunas|\bacc\b|bca finance|\boto\b|tenor|pinjaman|\bkta\b|gadai)/i;
  const catTo = (from, r) => from === 'Iuran' ? (CICILAN.test(String((r && (r.note || '') + ' ' + (r.merchant || '') + ' ' + (r.name || '')) || '')) ? 'Installment' : 'Lainnya') : CAT_RENAME[from];
  function renameCats() {
    let n = 0;
    ['tx', 'bills'].forEach((t) => list(t).forEach((r) => { const to = CAT_RENAME[r.cat] && catTo(r.cat, r); if (to) { save(t, Object.assign({}, r, { cat: to })); n++; } }));
    const lim = setting('limits', null);
    if (lim && lim.limits && Object.keys(CAT_RENAME).some((k) => lim.limits[k] !== undefined)) {
      const l2 = Object.assign({}, lim.limits); Object.keys(CAT_RENAME).forEach((k) => { if (l2[k] !== undefined) { l2[CAT_RENAME[k]] = num(l2[CAT_RENAME[k]]) || l2[k]; delete l2[k]; } });
      save('settings', Object.assign({}, lim, { limits: l2 })); n++;
    }
    const mer = setting('merchants', null);
    if (mer && mer.map && Object.values(mer.map).some((v) => CAT_RENAME[v])) {
      const m2 = {}; Object.keys(mer.map).forEach((k) => { m2[k] = CAT_RENAME[mer.map[k]] ? catTo(mer.map[k], { note: k }) : mer.map[k]; });
      save('settings', Object.assign({}, mer, { map: m2 })); n++;
    }
    return n;
  }
  function catLimits() { const r = setting('limits', null); return r && r.limits && typeof r.limits === 'object' ? r.limits : {}; }
  function billDue(b, ref) {
    ref = ref || todayStr();
    const day = Math.min(28, Math.max(1, num(b.dueDay) || 1));
    const thisM = ym(ref);
    let due = thisM + '-' + pad2(day);
    if (b.paidMonth === thisM) due = addMonths(thisM, 1) + '-' + pad2(day);
    return due;
  }
  function nextDate(d, ref) {   // tanggal penting setiap tahun
    ref = ref || todayStr();
    const p = String(d.date).split('-'); const y = toDate(ref).getFullYear();
    let s = y + '-' + p[1] + '-' + p[2];
    if (s < ref) s = (y + 1) + '-' + p[1] + '-' + p[2];
    return s;
  }
  function dateLabel(d, on) {
    const y0 = num(String(d.date).slice(0, 4)); const y = toDate(on).getFullYear();
    let extra = '';
    if (d.showYear && y0 > 1900) extra = d.kind === 'Ulang tahun' ? ' ke-' + (y - y0) : ' ke-' + (y - y0);
    return d.name + extra;
  }
  function occurrences(a, from, to) {   // agenda berulang, paling banyak 52 kali
    const out = []; if (!a.date) return out;
    const rep = a.repeat || 'Tidak';
    let d = a.date, n = 0;
    while (d <= to && n < 52) {
      const end = a.endDate && a.endDate > a.date ? addDays(d, daysBetween(a.date, a.endDate)) : d;
      if (end >= from) out.push(d);
      if (rep === 'Tidak') break;
      n++;
      if (rep === 'Setiap minggu') d = addDays(d, 7);
      else if (rep === 'Setiap bulan') { const x = toDate(a.date); const m = addMonths(ym(a.date), n); d = m + '-' + pad2(Math.min(x.getDate(), 28)); }
      else if (rep === 'Setiap tahun') d = (toDate(a.date).getFullYear() + n) + a.date.slice(4);
      else break;
    }
    return out;
  }
  function agendaOn(day) {
    return list('agenda').filter((a) => occurrences(a, day, day).some((d) => d === day || (a.endDate && d <= day && addDays(d, daysBetween(a.date, a.endDate)) >= day)))
      .sort((x, y) => String(x.start || '00').localeCompare(String(y.start || '00')));
  }
  function datesOn(day) { return list('dates').filter((d) => d.date && String(d.date).slice(5) === day.slice(5)); }
  function billsOn(day) { return list('bills').filter((b) => billDue(b) === day); }
  function upcomingDates(days) {
    const t = todayStr();
    return list('dates').map((d) => ({ d: d, on: nextDate(d, t) })).filter((x) => daysBetween(t, x.on) <= days).sort((a, b) => a.on.localeCompare(b.on));
  }
  function noteAlerts() {
    const t = todayStr();
    return list('notes').filter((n) => n.expiry).map((n) => ({ n: n, left: daysBetween(t, n.expiry) }))
      .filter((x) => x.left <= num(x.n.remindMonths || 6) * 30.5).sort((a, b) => a.left - b.left);
  }

  /* ============ 7. LAYAR UTAMA ============ */
  const VIEWS = {};
  function route() { return (location.hash || '#today').slice(1).split('/')[0] || 'today'; }
  function render() {
    if (!S.unlocked) return;
    document.body.classList.toggle('hide-num', S.hide);
    const v = route(); const fn = VIEWS[v] || VIEWS.today;
    const ae = document.activeElement;
    if (ae && ae.id === 'tx-q' && v === 'finance' && $('#view').contains(ae)) { S.renderOnBlur = true; paintSync(); return; }
    $('#view').innerHTML = fn();
    $('#top').innerHTML = topBar(v);
    $('#nav').innerHTML = navHtml(v);
    paintSync(); hydratePhotos(); dateHints($('#view')); fitNumbers($('#view')); bindTxSearch($('#view'));
    if (S.renderAfter) { const f = S.renderAfter; S.renderAfter = null; f(); }
  }
  function topBar(v) {
    const u = S.cfg.user;
    const back = v !== 'today' ? '<a href="' + (v === 'trip' ? '#planning' : v === 'memories' || v === 'review' ? '#story' : v === 'report' || v === 'rekon' ? '#finance' : ['finance', 'calendar', 'living', 'menu'].indexOf(v) >= 0 ? '#today' : '#menu') + '" class="circle glass" aria-label="Kembali" style="color:#1F2437">' + BACK + '</a>' : '';
    return '<div class="top">' + (back || '<div class="brand"><img src="icon-192.png" alt="Logo everyday"><div><b>everyday<i>.</i></b><small>Our Life, Our Plans, Our Journey.</small></div></div>') +
      '<div class="top-actions"><span id="syncdot" class="sync-dot" title="Sinkron"></span>' +
      '<button class="circle glass" data-act="toggle-hide" aria-label="' + (S.hide ? 'Tampilkan angka' : 'Sembunyikan angka') + '">' + EYE(S.hide) + '</button>' +
      '<button class="circle glass" data-act="settings" aria-label="Pengaturan">' + GEAR + '</button>' +
      '<span class="av ' + (role(u) === 'B' ? 'F' : 'P') + '">' + esc(String(u).charAt(0)) + '</span></div></div>';
  }
  const NAV = [['today', 'my-today', 'Beranda'], ['finance', 'tunai', 'Keuangan'], ['calendar', 'kalender-bersama', 'Kalender'], ['living', 'meal-journal', 'Makan'], ['menu', 'pengaturan', 'Semua menu']];
  function navHtml(v) {
    const owner = { today: 'today', finance: 'finance', report: 'finance', rekon: 'finance', calendar: 'calendar', living: 'living' }[v] || 'menu';
    return NAV.map((n) => '<a href="#' + n[0] + '" class="' + (owner === n[0] ? 'on' : '') + '">' + icon(n[1], 30, { dim: owner !== n[0] }) + n[2] + '</a>').join('');
  }
  function head(kicker, title, sub) { return '<div class="head"><div><div class="kicker">' + esc(kicker) + '</div><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div></div>'; }
  function hero(k, big, s, ic, extra) {
    return '<div class="hero"><div class="hero-ic">' + icon(ic, 88) + '</div><div class="k">' + k + '</div><div class="big">' + big + '</div><div class="s">' + s + '</div>' + (extra || '') + '</div>';
  }
  function greet() { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; }

  // ---------- Beranda
  VIEWS.today = function () {
    const t = todayStr(); const u = S.cfg.user;
    const ag = agendaOn(t); const imp = datesOn(t);
    const todos = list('todos'); const open = todos.filter((x) => !x.done);
    const doneToday = todos.filter((x) => x.done && String(x.doneAt || '').slice(0, 10) === t).length;
    const spentToday = sum(list('tx').filter((x) => x.date === t));
    const tomorrow = datesOn(addDays(t, 1));
    const parts = [];
    parts.push(ag.length + ' agenda'); parts.push(open.length + ' to-do');
    let tail = '';
    if (imp.length) tail = 'hari ini ' + dateLabel(imp[0], t);
    else if (tomorrow.length) tail = 'besok ' + dateLabel(tomorrow[0], addDays(t, 1));
    const summary = parts.join(', ') + (tail ? ', dan ' + tail + '.' : '.');
    const totalTodoToday = open.length + doneToday;
    const pct = totalTodoToday ? Math.round(doneToday / totalTodoToday * 100) : 0;
    let h = hero(esc(fmtLong(t)), greet() + ', ' + esc(u), esc(summary), 'my-today',
      '<div class="hbar"><div><i style="width:' + pct + '%"></i></div><span>To-do hari ini ' + pct + '%</span></div>');
    h += '<div class="grid3"><button class="stat glass" data-act="go" data-v="finance">' + icon('tunai', 34) + '<b>' + money(spentToday) + '</b><small>Pengeluaran hari ini</small></button>' +
      '<button class="stat glass" data-act="go" data-v="todo">' + icon('todo', 34) + '<b>' + doneToday + ' dari ' + totalTodoToday + '</b><small>To-do selesai</small></button>' +
      '<button class="stat glass" data-act="go" data-v="living">' + icon('meal-journal', 34) + '<b>' + kcalOf(u, t).toLocaleString('id-ID') + '</b><small>Kalori hari ini</small></button></div>';
    // perlu perhatian
    const alerts = [];
    list('bills').forEach((b) => { const d = billDue(b); const n = daysBetween(t, d); if (n <= 3) alerts.push({ s: n, html: row(catIcon(b.cat), 'Tagihan ' + b.name, fmtMid(d) + ' · ' + relDay(n), money(b.amount), 'bill-open', ' data-id="' + b.id + '"') }); });
    upcomingDates(7).forEach((x) => { const n = daysBetween(t, x.on); alerts.push({ s: n, html: row(x.d.kind === 'Ulang tahun pernikahan' ? 'kenangan' : 'hiburan', dateLabel(x.d, x.on), fmtMid(x.on) + ' · ' + relDay(n), '', 'date-open', ' data-id="' + x.d.id + '"') }); });
    noteAlerts().forEach((x) => alerts.push({ s: x.left, html: row(NOTE_ICON[x.n.category] || 'rekening', x.n.title + (x.left < 0 ? ' sudah habis masa berlakunya' : ' habis masa berlakunya'), fmtLong(x.n.expiry) + ' · ' + relDay(x.left), '', 'note-open', ' data-id="' + x.n.id + '"') }));
    planAlerts(t).forEach((a) => alerts.push(a));
    const md = t.slice(5); if (md >= '12-24' || md <= '01-07') { const ry = md >= '12-24' ? t.slice(0, 4) : String(Number(t.slice(0, 4)) - 1); alerts.push({ s: 0, html: row('annual-review', 'Annual life review ' + ry + ' sudah siap', 'Rangkuman tahun kita, bisa dibagikan ke keluarga', '', 'go', ' data-v="review"') }); }
    if (alerts.length) h += '<div class="card glass">' + h2('Perlu perhatian', 'jatuh-tempo') + alerts.sort((a, b) => a.s - b.s).slice(0, 6).map((a) => a.html).join('') + '</div>';
    h += quickMenu(t);
    // agenda hari ini
    let agh = h2('Agenda hari ini', 'kalender-bersama', '<button data-act="go" data-v="calendar">Lihat kalender</button>');
    imp.forEach((d) => { agh += row('hiburan', dateLabel(d, t), d.kind); });
    ag.forEach((a) => { agh += row(agIcon(a), (a.start ? a.start.replace(':', '.') + ' ' : '') + a.title, [a.location, (a.who || []).join(', ')].filter(Boolean).join(' · '), '', 'agenda-open', ' data-id="' + a.id + '" data-day="' + t + '"'); });
    if (!ag.length && !imp.length) agh += '<div class="empty">Belum ada agenda hari ini.</div>';
    agh += '<div class="chips"><button class="chip" data-act="agenda-new" data-day="' + t + '">Tambah agenda</button>' + (ag.length ? shareBtn('share-day', 'Bagikan ke WhatsApp', ' data-day="' + t + '"', true) : '') + '</div>';
    h += '<div class="card glass">' + agh + '</div>';
    const menu = list('plan').filter((x) => x.date === t);
    if (menu.length) h += '<div class="card glass">' + h2('Menu hari ini', 'meal-planner', '<button data-act="liv-go" data-v="Meal planner">Lihat seminggu</button>') + PLAN_SLOTS.map((sl) => menu.filter((x) => x.slot === sl).map((x) => row(SLOT_ICON[sl], x.menu, sl, '', 'plan-open', ' data-id="' + x.id + '"')).join('')).join('') + '</div>';
    // to-do
    let td = h2(berdua('To-do berdua', 'To-do'), 'todo', open.length + ' tersisa');
    open.sort(todoSort).slice(0, 5).forEach((x) => { td += todoRow(x); });
    if (!open.length) td += '<div class="empty">Semua to-do sudah selesai.</div>';
    td += '<div class="chips"><button class="chip" data-act="todo-new">Tambah to-do</button></div>';
    h += '<div class="card glass">' + td + '</div>';
    return h;
  };
  function agIcon(a) { return { Sekolah: 'sekolah', Pekerjaan: 'kalender', Pribadi: 'kebutuhan-diri', Keluarga: 'agenda-keluarga', 'Keluarga besar': 'agenda-keluarga' }[a.category] || 'kalender-bersama'; }
  function todoSort(a, b) { return String(a.due || '9999').localeCompare(String(b.due || '9999')); }
  function todoRow(x) {
    const meta = [x.due ? fmtMid(x.due) + (daysBetween(todayStr(), x.due) < 0 && !x.done ? ' · lewat' : '') : '', x.category, x.note].filter(Boolean).join(' · ');
    return '<div class="row"><button class="check' + (x.done ? ' done' : '') + '" data-act="todo-toggle" data-id="' + x.id + '" aria-label="' + (x.done ? 'Tandai belum' : 'Tandai selesai') + '">' + (x.done ? CHECK : '') + '</button>' +
      '<button class="t" data-act="todo-open" data-id="' + x.id + '" style="text-align:left"><b class="' + (x.done ? 'strike' : '') + '">' + esc(x.title) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</button>' + who(x.who || 'Berdua') + '</div>';
  }

  // ---------- The Foundation
  VIEWS.foundation = function () {
    const t = todayStr(); const m = ym(t);
    let h = head('Semua menu', 'Rumah tangga', 'Dasar rumah tangga ' + famName());
    h += '<a href="#finance" style="text-decoration:none;color:#fff">' + financeHero(m) + '</a>';
    // minggu ini
    const d0 = toDate(t); const mon = addDays(t, -((d0.getDay() + 6) % 7));
    let wk = '<button class="week" data-act="go" data-v="calendar" style="width:100%">';
    for (let i = 0; i < 7; i++) { const d = addDays(mon, i); wk += '<div class="wd' + (d === t ? ' on' : '') + '"><small>' + HARI[toDate(d).getDay()] + '</small><b>' + toDate(d).getDate() + '</b><div class="dots">' + dayDots(d, d === t) + '</div></div>'; }
    wk += '</button>';
    h += '<div class="card glass">' + h2('Kalender bersama', 'kalender-bersama', '<button data-act="go" data-v="calendar">Lihat sebulan</button>') + wk + legend() + '</div>';
    // tanggal penting
    const up = upcomingDates(30);
    let tp = h2('Tanggal penting', 'agenda-keluarga', '30 hari ke depan');
    up.slice(0, 5).forEach((x) => { const n = daysBetween(t, x.on); tp += row(x.d.kind === 'Ulang tahun pernikahan' ? 'kenangan' : 'hiburan', dateLabel(x.d, x.on), fmtMid(x.on), n <= 1 ? '<span style="color:#A8406A">' + relDay(n) + '</span>' : n + ' hari', 'date-open', ' data-id="' + x.d.id + '"'); });
    if (!up.length) tp += '<div class="empty">Belum ada tanggal penting dalam 30 hari ke depan.</div>';
    tp += '<div class="muted">Ulang tahun ' + esc(adults().concat(fam().kids).join(', ')) + ', orang tua, dan ulang tahun pernikahan diingatkan 7 hari dan 1 hari sebelumnya.</div><div class="chips"><button class="chip" data-act="date-new">Tambah tanggal penting</button><button class="chip" data-act="dates-all">Lihat semua</button></div>';
    h += '<div class="card glass">' + tp + '</div>';
    // notes
    h += '<div class="card glass">' + row('rekening', 'Notes penting', 'Paspor, nomor pelanggan listrik, internet, asuransi', list('notes').length + ' catatan', 'go', ' data-v="notes"') + '</div>';
    h += todoCard();
    // akun
    h += '<div class="card glass">' + h2('Akun dan data', 'profil') +
      row('profil', famName(), 'Kamu masuk sebagai ' + S.cfg.user + berdua(', PIN masing-masing'), '<span style="color:#3F49D6">Aktif</span>', 'settings') +
      row('data-bersama', 'Data bersama', 'Keuangan, kalender, to-do, tanggal penting, notes', '<span style="color:#5B6178">' + (S.cfg.mode === 'sheet' ? 'Sheet bersama' : 'HP ini saja') + '</span>', 'settings') +
      row('privasi', 'Data rahasia', 'Nomor paspor dikunci dengan kata kunci rahasia keluarga', '<span style="color:#C2527F">Terkunci</span>', 'settings') + '</div>';
    return h;
  };
  function todoCard() {
    // to-do
    const f = S.todoFilter; const todos = list('todos').filter((x) => f === 'Semua' || x.category === f || x.who === f);
    const open = todos.filter((x) => !x.done).sort(todoSort); const done = todos.filter((x) => x.done).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt))).slice(0, 5);
    let td = h2('To-do list', 'todo', open.length + ' tersisa') + chips(['Semua'].concat(duo() ? adults() : []).concat(TODO_CATS), f, 'todo-filter');
    open.forEach((x) => { td += todoRow(x); });
    done.forEach((x) => { td += todoRow(x); });
    if (!todos.length) td += '<div class="empty">Belum ada to-do.</div>';
    td += '<div class="chips"><button class="chip" data-act="todo-new">Tambah to-do</button>' + (open.length ? shareBtn('share-todos', 'Bagikan ke WhatsApp', '', true) : '') + '</div>';
    return '<div class="card glass">' + td + '</div>';
  }
  function dayDots(d, white) {
    const ds = [];
    agendaOn(d).forEach((a) => { const w = (a.who && a.who[0]) || 'Berdua'; ds.push(COLOR[role(w)] || COLOR.Both); });
    if (datesOn(d).length) ds.push(COLOR.penting);
    if (billsOn(d).length) ds.push(COLOR.tagihan);
    if (tripsOn(d).length) ds.unshift(COLOR.trip);
    return ds.slice(0, 3).map((c) => '<i style="background:' + (white ? '#fff' : c) + '"></i>').join('');
  }
  function legend() { return '<div class="legend">' + (duo() ? [[fam().A, COLOR.A], [fam().B, COLOR.B], ['Berdua', COLOR.Both]] : [[fam().A, COLOR.A]]).concat([['Tanggal penting', COLOR.penting], ['Tagihan', COLOR.tagihan]]).concat(list('trips').length ? [['Perjalanan', COLOR.trip]] : []).map((x) => '<span><i style="background:' + x[1] + '"></i>' + esc(x[0]) + '</span>').join('') + '</div>'; }
  function financeHero(m, whoF) {
    const tx = txMonth(m, whoF); const spent = sum(tx); const prev = sum(txMonth(addMonths(m, -1), whoF)); const b = budget();
    const diff = prev ? Math.round((spent - prev) / prev * 100) : 0;
    const sub = b ? 'Pengeluaran ' + (m === ym(todayStr()) ? 'bulan ini' : monthName(m)) + ', ' + Math.round(spent / b * 100) + ' persen dari anggaran ' + (S.hide ? 'Rp•••••' : rupiah(b)) + '.' : 'Pengeluaran ' + (m === ym(todayStr()) ? 'bulan ini' : monthName(m)) + '. Anggaran bulanan bisa diisi di Pengaturan.';
    const pills = '<div class="pills"><span>' + BULAN[toDate(addMonths(m, -1) + '-01').getMonth()] + ' ' + money(prev) + '</span>' + (prev ? '<span>' + (diff > 0 ? 'Naik ' + diff : diff < 0 ? 'Turun ' + (-diff) : 'Sama') + (diff ? ' persen' : '') + '</span>' : '') + '</div>';
    return hero('Keuangan · ' + monthName(m), money(spent), sub, 'tunai', pills);
  }

  // ---------- Keuangan
  VIEWS.finance = function () {
    const m = S.month || ym(todayStr()); const wf = S.finWho;
    const tx = txMonth(m, wf);
    let h = head('everyday.', 'Keuangan', 'Catatan pengeluaran ' + famName());
    h += '<div class="chips" style="justify-content:space-between;align-items:center"><button class="chip" data-act="month" data-v="-1">‹ ' + BULAN[toDate(addMonths(m, -1) + '-01').getMonth()] + '</button><b style="font-size:15px">' + monthName(m) + '</b><button class="chip" data-act="month" data-v="1"' + (m >= ym(todayStr()) ? ' disabled style="opacity:.4"' : '') + '>' + BULAN[toDate(addMonths(m, 1) + '-01').getMonth()] + ' ›</button></div>';
    h += '<div class="tapable" data-act="fin-detail" data-v="" role="button" aria-label="Lihat rincian pengeluaran bulan ini">' + financeHero(m, wf) + '</div>';
    if (duo()) h += chips(['Semua', 'Bersama', fam().A, fam().B], wf === 'Berdua' ? 'Bersama' : wf, 'fin-who');
    h += '<div class="grid4q"><button class="quick glass" data-act="paste" data-v="voice">' + icon('smart-assistant', 40) + 'Bicara</button><button class="quick glass" data-act="paste" data-v="text">' + icon('ngobrol', 40) + 'Paste teks</button><button class="quick glass" data-act="paste" data-v="photo">' + icon('ewallet', 40) + 'Foto invoice</button><button class="quick glass" data-act="tx-new">' + icon('todo', 40) + 'Ketik manual</button></div>';
    // per kategori
    const byCat = {}; tx.forEach((t) => { byCat[t.cat || 'Lainnya'] = (byCat[t.cat || 'Lainnya'] || 0) + num(t.amount); });
    const total = sum(tx); const lim = catLimits();
    let c = h2('Pengeluaran per kategori', 'laporan', esc(BULAN[toDate(m + '-01').getMonth()]));
    const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
    cats.forEach((k) => {
      const l = num(lim[k]);
      c += '<div class="tapable" data-act="fin-detail" data-v="' + esc(k) + '" role="button" aria-label="Lihat rincian ' + esc(k) + '">' +
        (l ? bar(k, money(byCat[k]) + ' dari ' + money(l), byCat[k] / l * 100, byCat[k] > l ? 'over' : '') : bar(k, money(byCat[k]) + ' · ' + Math.round(byCat[k] / (total || 1) * 100) + ' persen', byCat[k] / (total || 1) * 100, k === 'Hiburan' ? 'pink' : '')) + '</div>';
    });
    if (!cats.length) c += '<div class="empty">Belum ada pengeluaran di ' + monthName(m) + '.</div>';
    else c += '<div class="muted">Ketuk kategori atau angka total untuk melihat rinciannya.</div>';
    // per orang
    if (total && wf === 'Semua' && duo()) {
      const p = sum(tx.filter((t) => t.who === fam().A)), f = sum(tx.filter((t) => t.who === fam().B)), b2 = sum(tx.filter((t) => t.who === 'Berdua'));
      c += '<div class="muted">Dibayar ' + esc(fam().A) + ' ' + (S.hide ? 'Rp•••••' : rupiah(p)) + ', ' + esc(fam().B) + ' ' + (S.hide ? 'Rp•••••' : rupiah(f)) + ', berdua ' + (S.hide ? 'Rp•••••' : rupiah(b2)) + '.</div>';
    }
    c += '<div class="chips"><button class="chip" data-act="go" data-v="rekon">Rekon bulanan</button><button class="chip" data-act="go" data-v="report">Laporan bulanan</button><button class="chip" data-act="export-csv">Ekspor Excel</button>' + shareBtn('share-month', 'Bagikan ringkasan', '', true) + '</div>';
    h += '<div class="card glass">' + c + '</div>';
    // anggaran acara khusus
    let sp = h2('Anggaran acara khusus', 'anggaran-perjalanan', '<button data-act="special-new">Tambah</button>');
    const specials = list('specials').sort((a, b) => String(a.from).localeCompare(String(b.from)));
    specials.forEach((s) => { const used = sum(list('tx').filter((t) => t.special === s.id)); const b = num(s.amount); sp += '<button data-act="special-open" data-id="' + s.id + '" style="text-align:left">' + bar(s.name + (s.from ? ', ' + BULAN[toDate(s.from).getMonth()] : ''), b ? money(used) + ' dari ' + money(b) : money(used) + ' terpakai', b ? used / b * 100 : 0, b && used > b ? 'over' : '') + '</button>'; });
    if (!specials.length) sp += '<div class="empty">Untuk momen setahun sekali, misalnya liburan, tahun ajaran baru, atau Lebaran.</div>';
    else sp += '<div class="muted">Pilih acara khusus saat mencatat, supaya pengeluarannya terhitung di sini.</div>';
    h += '<div class="card glass">' + sp + '</div>';
    // tagihan
    let bl = h2('Tagihan rutin', 'jatuh-tempo', '<button data-act="bill-new">Tambah</button>'); const t = todayStr();
    list('bills').map((b) => ({ b: b, d: billDue(b) })).sort((a, b) => a.d.localeCompare(b.d)).forEach((x) => {
      const n = daysBetween(t, x.d); const paid = x.b.paidMonth === ym(t);
      bl += '<div class="row">' + tic(catIcon(x.b.cat)) + '<button class="t" data-act="bill-open" data-id="' + x.b.id + '" style="text-align:left"><b>' + esc(x.b.name) + '</b><small>' + (paid ? 'Lunas bulan ini · berikutnya ' + fmtMid(x.d) : fmtMid(x.d) + ' · ' + relDay(n)) + '</small></button><span class="amt">' + money(x.b.amount) + '</span>' + (paid ? '<span class="tag indigo">Lunas</span>' : '<button class="tag" data-act="bill-pay" data-id="' + x.b.id + '">Bayar</button>') + '</div>';
    });
    if (!list('bills').length) bl += '<div class="empty">Tambahkan listrik, internet, uang sekolah, dan tagihan lain yang datang setiap bulan.</div>';
    h += '<div class="card glass">' + bl + '</div>';
    // catatan
    let cl = h2('Catatan ' + monthName(m), 'laporan', tx.length + ' catatan');
    cl += '<div class="txq"><input class="in" id="tx-q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Cari catatan di semua bulan" placeholder="Cari di semua bulan, misalnya bensin atau 25.000" value="' + esc(S.txQ || '') + '"></div><div id="tx-results"></div><div id="tx-month">';
    const sorted = tx.slice().sort((a, b) => (b.date + b.updatedAt).localeCompare(a.date + a.updatedAt));
    let lastD = '';
    sorted.forEach((x) => {
      if (x.date !== lastD) { cl += '<div class="muted" style="font-weight:700;margin-top:4px">' + fmtMid(x.date) + '</div>'; lastD = x.date; }
      cl += row(catIcon(x.cat), x.note || x.cat, [x.cat, x.wallet, x.who].filter(Boolean).join(' · '), '-' + money(x.amount), 'tx-open', ' data-id="' + x.id + '"');
    });
    if (!tx.length) cl += '<div class="empty">Ketuk tombol tambah untuk mencatat pengeluaran pertama.</div>';
    cl += '</div>';
    h += '<div class="card glass">' + cl + '</div>';
    return h;
  };

  /* ---------- Cari catatan pengeluaran di semua bulan ---------- */
  const plain = (v) => String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function amountToken(w) {
    const m = /^(?:rp\.?)?(\d[\d.,]*)(rb|ribu|k|jt|juta)?$/.exec(w); if (!m) return null;
    let d = m[1];
    if (m[2]) { const n = Number(d.replace(/\./g, '').replace(',', '.')); if (!isFinite(n)) return null; return String(Math.round(n * (/^(rb|ribu|k)$/.test(m[2]) ? 1000 : 1000000))); }
    if (/,\d{1,2}$/.test(d)) d = d.replace(/,\d{1,2}$/, '');
    return d.replace(/[.,]/g, '');
  }
  function searchTx(q) {
    const words = plain(q).replace(/\brp\.?\s+(?=\d)/g, 'rp').replace(/\s+/g, ' ').trim().split(' ').filter((w) => w && w !== 'rp');
    if (!words.length || plain(q).trim().length < 2) return null;
    const specials = {}; list('specials').forEach((x) => { specials[x.id] = x.name; });
    const hits = [];
    list('tx').forEach((t) => {
      const hay = plain([t.note, t.merchant, t.cat, t.wallet, t.who, t.source, specials[t.special], fmtLong(t.date)].filter(Boolean).join(' '));
      const amt = String(num(t.amount)); let exact = false;
      const okAll = words.every((w) => {
        const a = amountToken(w);
        if (a && /\d{2,}/.test(a)) { if (amt === a) { exact = true; return true; } return hay.indexOf(w) >= 0; }
        return hay.indexOf(w) >= 0;
      });
      if (okAll) hits.push({ t: t, exact: exact });
    });
    return hits.sort((a, b) => (b.exact - a.exact) || (b.t.date + (b.t.updatedAt || '')).localeCompare(a.t.date + (a.t.updatedAt || ''))).map((x) => x.t);
  }
  function paintTxSearch(root) {
    const q = $('#tx-q', root), out = $('#tx-results', root), mon = $('#tx-month', root); if (!q || !out || !mon) return;
    const hits = searchTx(q.value);
    if (!hits) { out.innerHTML = ''; mon.hidden = false; return; }
    mon.hidden = true;
    if (!hits.length) { out.innerHTML = '<div class="empty">Belum pernah dicatat. Tidak ada catatan yang cocok dengan \u201c' + esc(q.value.trim()) + '\u201d di semua bulan.</div>'; return; }
    let h = '<div class="muted">' + hits.length + ' catatan cocok, total ' + money(sum(hits)) + '. Ketuk catatan untuk mengubahnya.</div>';
    hits.slice(0, 50).forEach((x) => {
      h += row(catIcon(x.cat), x.note || x.cat, [fmtShort(x.date), x.cat, x.wallet, x.who].filter(Boolean).join(' · '), '-' + money(x.amount), 'tx-open', ' data-id="' + esc(x.id) + '"');
    });
    if (hits.length > 50) h += '<div class="muted">Menampilkan 50 catatan terbaru. Tambahkan kata lain supaya hasilnya lebih sempit.</div>';
    out.innerHTML = h;
  }
  function bindTxSearch(root) {
    const q = $('#tx-q', root); if (!q) return;
    q.addEventListener('input', () => { S.txQ = q.value; paintTxSearch(root); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } });
    q.addEventListener('blur', () => { if (S.renderOnBlur) { S.renderOnBlur = false; setTimeout(() => { if (document.activeElement !== q) render(); }, 350); } });
    if (S.txQ) paintTxSearch(root);
  }

  /* ---------- Rekon bulanan: catatan double, angka janggal, terbesar, dibanding bulan lalu, saran hemat ---------- */
  function rekonCfg() { const r = setting('rekon', null); return Object.assign({ id: 'rekon', notDup: [], okAmt: [], done: {} }, r || {}); }
  const nameKey = (t) => String((t.merchant || '') + ' ' + (t.note || '')).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  function sameName(a, b) {
    const ka = nameKey(a), kb = nameKey(b); if (!ka || !kb) return !ka && !kb;
    if (ka === kb) return true;
    const wa = ka.split(' ').filter((w) => w.length >= 4 && w !== 'shopee').slice(0, 6), wb = kb.split(' ').filter((w) => w.length >= 4 && w !== 'shopee').slice(0, 6);
    return wa.some((w) => wb.indexOf(w) >= 0);
  }
  function rekonData(m) {
    const cfg = rekonCfg(); const tx = txMonth(m).slice().sort((a, b) => (a.date + (a.updatedAt || '')).localeCompare(b.date + (b.updatedAt || '')));
    const used = {}, pairs = [];
    for (let i = 0; i < tx.length; i++) {
      if (used[tx[i].id]) continue;
      for (let j = i + 1; j < tx.length; j++) {
        const a = tx[i], b = tx[j]; if (used[b.id] || num(a.amount) !== num(b.amount) || !num(a.amount)) continue;
        if (Math.abs(daysBetween(a.date, b.date)) > 1 || !sameName(a, b)) continue;
        const key = [a.id, b.id].sort().join('|'); if (cfg.notDup.indexOf(key) >= 0) continue;
        pairs.push([a, b]); used[a.id] = used[b.id] = 1; break;
      }
    }
    const since = addMonths(m, -3) + '-01';
    const hist = list('tx').filter((t) => t.date >= since && ym(t.date) <= m);
    const odd = tx.filter((t) => {
      if (cfg.okAmt.indexOf(t.id) >= 0 || used[t.id]) return false;
      const a = num(t.amount); if (a >= 25000000) return true;
      const others = hist.filter((x) => x.id !== t.id && (x.cat || 'Lainnya') === (t.cat || 'Lainnya')).map((x) => num(x.amount)).sort((x, y) => x - y);
      if (others.length < 3 || a < 500000) return false;
      const med = others[Math.floor(others.length / 2)]; return med > 0 && a > med * 10;
    });
    return { tx: tx, pairs: pairs, odd: odd, cfg: cfg };
  }
  VIEWS.rekon = function () {
    const m = S.month || ym(todayStr()); const R = rekonData(m); const tx = R.tx; const total = sum(tx);
    const n = R.pairs.length + R.odd.length;
    const after = total - R.pairs.reduce((s2, p) => s2 + num(p[1].amount), 0) - sum(R.odd);
    const done = R.cfg.done && R.cfg.done[m];
    let h = head('Keuangan', 'Rekon bulanan', 'Periksa catatan ' + monthName(m) + ' sebelum bulan ditutup');
    h += '<div class="chips" style="justify-content:space-between;align-items:center"><button class="chip" data-act="month" data-v="-1">‹ ' + BULAN[toDate(addMonths(m, -1) + '-01').getMonth()] + '</button><b style="font-size:15px">' + monthName(m) + '</b><button class="chip" data-act="month" data-v="1"' + (m >= ym(todayStr()) ? ' disabled style="opacity:.4"' : '') + '>' + BULAN[toDate(addMonths(m, 1) + '-01').getMonth()] + ' ›</button></div>';
    const pills = '<div class="pills">' + (R.pairs.length ? '<span>' + R.pairs.length + ' kemungkinan double</span>' : '') + (R.odd.length ? '<span>' + R.odd.length + ' angka janggal</span>' : '') + (done ? '<span>Sudah direkon ' + esc(fmtMid(done)) + '</span>' : '') + '</div>';
    h += hero('Rekon ' + monthName(m), n ? n + ' catatan perlu dicek' : 'Semua catatan terlihat wajar',
      'Total tercatat ' + money(total) + ' dari ' + tx.length + ' catatan.' + (n ? ' Kalau yang ditandai memang salah, totalnya jadi ' + money(after) + '.' : ''), 'laporan', pills);
    // 1. double
    let c = h2('1. Kemungkinan double', 'laporan', R.pairs.length ? R.pairs.length + ' pasang' : '');
    if (!R.pairs.length) c += '<div class="empty">Tidak ada catatan dengan jumlah, nama, dan tanggal yang sama.</div>';
    R.pairs.forEach((p) => {
      const src = (t) => [fmtMid(t.date), t.source ? 'dari ' + t.source : '', t.who ? 'dicatat ' + t.who : ''].filter(Boolean).join(' · ');
      c += '<div class="rk-box">' + row(catIcon(p[0].cat), p[0].note || p[0].cat, src(p[0]), money(p[0].amount), 'tx-open', ' data-id="' + p[0].id + '"') + row(catIcon(p[1].cat), p[1].note || p[1].cat, src(p[1]), money(p[1].amount), 'tx-open', ' data-id="' + p[1].id + '"') +
        '<div class="muted">Jumlahnya sama, namanya mirip, dan tanggalnya berdekatan.</div><div class="chips"><button class="chip on" data-act="rekon-del" data-id="' + p[1].id + '">Hapus yang kedua</button><button class="chip" data-act="rekon-notdup" data-v="' + esc([p[0].id, p[1].id].sort().join('|')) + '">Bukan double</button></div></div>';
    });
    h += '<div class="card glass">' + c + '</div>';
    // 2. janggal
    c = h2('2. Angka yang janggal', 'laporan', R.odd.length ? R.odd.length + ' catatan' : '');
    if (!R.odd.length) c += '<div class="empty">Tidak ada jumlah yang jauh di atas biasanya.</div>';
    R.odd.forEach((t) => {
      c += '<div class="rk-box">' + row(catIcon(t.cat), t.note || t.cat, [fmtMid(t.date), t.cat, t.source ? 'dari ' + t.source : ''].filter(Boolean).join(' · '), money(t.amount), 'tx-open', ' data-id="' + t.id + '"') +
        '<div class="muted">' + (num(t.amount) >= 25000000 ? 'Jumlahnya sangat besar.' : 'Lebih dari 10 kali pengeluaran ' + esc(t.cat || 'Lainnya') + ' biasanya.') + ' Bisa jadi nomor pesanan atau nomor referensi ikut terbaca sebagai harga.</div>' +
        '<div class="chips"><button class="chip on" data-act="tx-open" data-id="' + t.id + '">Ubah jumlahnya</button><button class="chip" data-act="rekon-ok" data-id="' + t.id + '">Sudah benar</button></div></div>';
    });
    c += '<div class="muted">Yang dicek: jumlah di atas 10 kali rata-rata kategorinya, dan jumlah di atas Rp25.000.000.</div>';
    h += '<div class="card glass">' + c + '</div>';
    // 3. terbesar
    const byCat = {}; tx.forEach((t) => { const k = t.cat || 'Lainnya'; byCat[k] = (byCat[k] || 0) + num(t.amount); });
    const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
    c = h2('3. Pengeluaran terbesar', 'laporan');
    cats.slice(0, 3).forEach((k) => { c += row(catIcon(k), k, tx.filter((t) => (t.cat || 'Lainnya') === k).length + ' catatan · ' + Math.round(byCat[k] / (total || 1) * 100) + ' persen', money(byCat[k]), 'fin-detail', ' data-v="' + esc(k) + '"'); });
    if (!cats.length) c += '<div class="empty">Belum ada pengeluaran di ' + monthName(m) + '.</div>'; else c += '<div class="muted">Ketuk satu baris untuk melihat catatannya.</div>';
    h += '<div class="card glass">' + c + '</div>';
    // 4. dibanding bulan lalu
    const pm = addMonths(m, -1); const prev = {}; txMonth(pm).forEach((t) => { const k = t.cat || 'Lainnya'; prev[k] = (prev[k] || 0) + num(t.amount); });
    const ch = Object.keys(Object.assign({}, prev, byCat)).map((k) => ({ k: k, now: byCat[k] || 0, was: prev[k] || 0 }))
      .filter((x) => x.was > 0 && Math.abs(x.now - x.was) / x.was > 0.1).sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was)).slice(0, 5);
    c = h2('4. Dibanding ' + BULAN[toDate(pm + '-01').getMonth()], 'laporan');
    const maxv = Math.max(1, ...ch.map((x) => Math.max(x.now, x.was)));
    ch.forEach((x) => { const up = x.now > x.was; const pct = Math.round(Math.abs(x.now - x.was) / x.was * 100);
      c += bar(x.k, (up ? 'Naik ' : 'Turun ') + pct + ' persen, dari ' + money(x.was), x.now / maxv * 100, up ? 'pink' : ''); });
    c += ch.length ? '<div class="muted">Hanya kategori yang naik atau turun lebih dari 10 persen.</div>' : '<div class="empty">' + (Object.keys(prev).length ? 'Tidak ada kategori yang berubah lebih dari 10 persen.' : 'Belum ada catatan di ' + monthName(pm) + ' untuk dibandingkan.') + '</div>';
    h += '<div class="card glass">' + c + '</div>';
    // 5. saran hemat
    const tips = [];
    const subs = tx.filter((t) => t.cat === 'Subscription');
    if (subs.length) { const names = []; subs.forEach((t) => { const nm = String(t.note || t.merchant || '').split(/[,:]/)[0].trim(); if (nm && names.indexOf(nm) < 0) names.push(nm); });
      tips.push(['langganan', 'Cek ' + subs.length + ' pembayaran subscription', 'Totalnya ' + money(sum(subs)) + '. ' + (names.length ? 'Ada ' + names.slice(0, 4).join(', ') + '. ' : '') + 'Berhentikan yang jarang dipakai.']); }
    const online = tx.filter((t) => /shopee|tokopedia|lazada|tiktok|blibli|bukalapak/i.test((t.merchant || '') + ' ' + (t.note || '')));
    if (online.length >= 3) tips.push(['ewallet', 'Belanja online ' + online.length + ' kali', 'Totalnya ' + money(sum(online)) + '. Coba gabungkan belanja jadi seminggu sekali supaya ongkos kirim lebih hemat.']);
    ch.filter((x) => x.now > x.was && x.now - x.was >= 300000 && (x.now - x.was) / x.was >= 0.3).slice(0, 2).forEach((x) => {
      const lim = catLimits()[x.k]; tips.push([catIcon(x.k), x.k + ' naik ' + Math.round((x.now - x.was) / x.was * 100) + ' persen', 'Dari ' + money(x.was) + ' menjadi ' + money(x.now) + '. ' + (lim ? 'Batasnya ' + money(lim) + '.' : 'Pasang batas bulanan di Pengaturan supaya diingatkan.')]); });
    const mk = byCat.Makan || 0; if (total && mk / total >= 0.2) tips.push(['makan', 'Makan di luar ' + Math.round(mk / total * 100) + ' persen dari pengeluaran', 'Totalnya ' + money(mk) + '. Masak di rumah dua kali seminggu bisa menekan angka ini.']);
    c = h2('5. Saran hemat', 'laporan') + (tips.length ? tips.map((x) => row(x[0], x[1], x[2])).join('') : '<div class="empty">Belum ada saran. Pengeluaran bulan ini terlihat wajar.</div>') + '<div class="muted">Saran dibuat dari catatan kalian sendiri, bukan dari bank.</div>';
    h += '<div class="card glass">' + c + '</div>';
    h += '<div class="card glass">' + h2('Sudah dicek semua?', 'laporan') + '<div class="muted">Setelah ditandai, rekon ' + monthName(m) + ' tersimpan. Catatan tetap bisa diubah kapan saja.</div><button class="btn" data-act="rekon-done">' + (done ? 'Tandai ulang sudah direkon' : 'Tandai ' + BULAN[toDate(m + '-01').getMonth()] + ' sudah direkon') + '</button></div>';
    return h;
  };
  VIEWS.report = function () {
    const m = S.month || ym(todayStr()); const tx = txMonth(m); const total = sum(tx);
    const byCat = {}; tx.forEach((t) => { byCat[t.cat || 'Lainnya'] = (byCat[t.cat || 'Lainnya'] || 0) + num(t.amount); });
    let h = head('Keuangan', 'Laporan ' + monthName(m), 'Siap dicetak atau disimpan sebagai PDF');
    h += '<div class="card glass">' + h2('Ringkasan', 'laporan') +
      '<div class="parsed"><span>Total pengeluaran</span><span>' + money(total) + '</span></div>' +
      '<div class="parsed"><span>Anggaran bulanan</span><span>' + (budget() ? money(budget()) : 'Belum diisi') + '</span></div>' +
      WHO().map((w) => '<div class="parsed"><span>Dibayar ' + (w === 'Berdua' ? 'berdua' : w) + '</span><span>' + money(sum(tx.filter((t) => t.who === w))) + '</span></div>').join('') +
      '<div class="parsed"><span>Jumlah catatan</span><span>' + tx.length + '</span></div></div>';
    h += '<div class="card glass">' + h2('Per kategori', 'insight') + Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).map((k) => bar(k, money(byCat[k]), byCat[k] / (total || 1) * 100)).join('') + '</div>';
    h += '<div class="card glass">' + h2('Semua catatan', 'laporan') + tx.slice().sort((a, b) => a.date.localeCompare(b.date)).map((x) => '<div class="parsed"><span>' + esc(fmtShort(x.date) + ' · ' + (x.note || x.cat) + ' · ' + x.who) + '</span><span>' + money(x.amount) + '</span></div>').join('') + '</div>';
    h += '<div class="btns no-print"><button class="btn" data-act="print">Cetak atau simpan PDF</button><button class="btn ghost" data-act="export-csv">Ekspor Excel</button></div>';
    return h;
  };

  // ---------- Kalender bulanan
  VIEWS.calendar = function () {
    const t = todayStr(); const sel = S.calSel || t; const m = S.calMonth || ym(sel);
    const first = toDate(m + '-01'); const lead = (first.getDay() + 6) % 7; const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    let g = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((n) => '<div class="dn' + (n === 'Minggu' ? ' sun' : '') + '">' + n + '</div>').join('');
    for (let i = 0; i < lead; i++) g += '<div></div>';
    for (let d = 1; d <= days; d++) {
      const ds = m + '-' + pad2(d); const dow = toDate(ds).getDay();
      const cls = 'md' + (ds === sel ? ' sel' : '') + (ds === t ? ' today' : '') + (dow === 0 ? ' sun' : '') + (datesOn(ds).length && ds !== sel ? ' imp' : '');
      g += '<button class="' + cls + '" data-act="cal-day" data-v="' + ds + '">' + d + '<span class="dots">' + dayDots(ds, ds === sel) + '</span></button>';
    }
    let h = head('Kalender bersama', monthName(m), 'Ketuk tanggal untuk melihat agendanya');
    h += '<div class="card glass"><div class="chips" style="justify-content:space-between;align-items:center"><button class="circle glass" data-act="cal-month" data-v="-1" aria-label="Bulan sebelumnya">' + BACK + '</button><b style="font-size:17px">' + monthName(m) + '</b><button class="circle glass" data-act="cal-month" data-v="1" aria-label="Bulan berikutnya" style="transform:scaleX(-1)">' + BACK + '</button></div>' +
      '<div class="month">' + g + '</div>' + legend() + (m !== ym(t) ? '<button class="chip" data-act="cal-today" style="align-self:center">Kembali ke hari ini</button>' : '') + '</div>';
    // daftar hari terpilih
    const ag = agendaOn(sel); const imp = datesOn(sel); const bills = billsOn(sel); const trs = tripsOn(sel);
    let dl = h2(fmtMid(sel), 'kalender-bersama', (ag.length + imp.length + bills.length + trs.length) + ' catatan');
    trs.forEach((tr) => { const k = daysBetween(tr.from, sel) + 1; const it = list('itin').filter((x) => x.trip === tr.id && x.date === sel).length; dl += row('travel', tr.name + ', hari ke-' + k, [tr.place, it ? it + ' rencana' : ''].filter(Boolean).join(' · '), '', 'go', ' data-v="trip/' + tr.id + '"'); });
    imp.forEach((d) => { dl += row(d.kind === 'Ulang tahun pernikahan' ? 'kenangan' : 'hiburan', dateLabel(d, sel), d.kind + (d.person ? ' · ' + d.person : ''), '', 'date-open', ' data-id="' + d.id + '"'); });
    ag.forEach((a) => { dl += row(agIcon(a), (a.start ? a.start.replace(':', '.') + (a.end ? ' sampai ' + a.end.replace(':', '.') : '') + ' ' : '') + a.title, [a.location, (a.who || []).join(', '), a.status && a.status !== 'Terjadwal' ? a.status : ''].filter(Boolean).join(' · '), '', 'agenda-open', ' data-id="' + a.id + '" data-day="' + sel + '"'); });
    bills.forEach((b) => { dl += row(catIcon(b.cat), 'Tagihan ' + b.name, 'Jatuh tempo', money(b.amount), 'bill-open', ' data-id="' + b.id + '"'); });
    if (!ag.length && !imp.length && !bills.length && !trs.length) dl += '<div class="empty">Tidak ada agenda di tanggal ini.</div>';
    dl += shareBtn('share-day', 'Bagikan ke WhatsApp', ' data-day="' + sel + '"');
    h += '<div class="card glass">' + dl + '</div>';
    h += '<button class="btn" data-act="agenda-new" data-day="' + sel + '">Tambah agenda</button>';
    return h;
  };

  // ---------- Notes penting
  VIEWS.notes = function () {
    const f = S.noteFilter; const all = list('notes');
    let h = head('Semua menu', 'Notes penting', 'Nomor yang sering dicari, di satu tempat');
    h += chips(['Semua'].concat(NOTE_CATS), f, 'note-filter');
    NOTE_CATS.filter((c) => f === 'Semua' || f === c).forEach((c) => {
      const ns = all.filter((n) => (NOTE_CATS.indexOf(n.category) >= 0 ? n.category : 'Lainnya') === c).sort((a, b) => String(a.title).localeCompare(String(b.title)));
      if (!ns.length) return;
      let card = h2(c, NOTE_ICON[c]);
      ns.forEach((n) => { card += noteRow(n); });
      h += '<div class="card glass">' + card + '</div>';
    });
    if (!all.length) h += '<div class="card glass"><div class="empty">Simpan nomor paspor dan masa berlakunya, ID pelanggan listrik, nomor internet, polis asuransi, dan nomor lain yang sering dicari.</div></div>';
    h += '<button class="btn" data-act="note-new">Tambah notes</button>';
    h += '<div class="muted" style="text-align:center;padding:0 10px">Nomor tersamar sampai kamu ketuk. Notes rahasia, seperti paspor, dikunci dengan kata kunci rahasia keluarga dan tidak bisa dibagikan ke WhatsApp.</div>';
    return h;
  };
  function mask(s) { s = String(s || ''); if (s.length <= 4) return '••••'; return s.slice(0, Math.min(4, s.length - 4)).replace(/./g, (c, i) => i === 0 ? c : '•') + ' •••• ' + s.slice(-2); }
  function noteRow(n) {
    const left = n.expiry ? daysBetween(todayStr(), n.expiry) : null;
    const meta = [n.expiry ? 'Berlaku sampai ' + fmtShort(n.expiry) : '', n.detail && !n.secret ? n.detail : ''].filter(Boolean).join(' · ');
    const shown = S.reveal && S.reveal[n.id];
    const numTxt = n.secret ? (shown ? esc(shown.number) : '•••• •••• ••') : (shown ? esc(n.number) : esc(mask(n.number)));
    let warn = '';
    if (left !== null && left <= num(n.remindMonths || 6) * 30.5) warn = '<div class="notice" style="margin-top:6px">' + (left < 0 ? 'Masa berlakunya sudah habis.' : 'Habis dalam ' + (left > 60 ? Math.round(left / 30.5) + ' bulan' : left + ' hari') + '.') + (n.category === 'Dokumen' && /paspor/i.test(n.title) ? ' Untuk umroh atau ke luar negeri, paspor harus berlaku minimal 6 bulan.' : '') + '</div>';
    return '<div class="row" style="align-items:flex-start">' + tic(NOTE_ICON[n.category] || 'rekening') + '<div class="t" style="display:flex;flex-direction:column;gap:3px"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b>' + esc(n.title) + '</b>' + (n.secret ? '<span class="tag">Terkunci</span>' : '') + '</div>' +
      '<button class="num" data-act="note-reveal" data-id="' + n.id + '" style="text-align:left">' + numTxt + '</button>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + warn +
      '<div class="chips" style="margin-top:4px"><button class="chip" data-act="note-open" data-id="' + n.id + '" style="padding:6px 10px;font-size:12px">Ubah</button>' + (shown ? '<button class="chip" data-act="note-copy" data-id="' + n.id + '" style="padding:6px 10px;font-size:12px">Salin nomor</button>' : '') + (!n.secret ? shareBtn('share-note', 'Bagikan', ' data-id="' + n.id + '"', true) : '') + '</div></div></div>';
  }

  // ---------- Aspek 2 sampai 4 (segera)
  function soon(n, title, sub, ic, items) {
    let h = head('Aspek ' + n, title, sub);
    h += hero('Segera hadir', title, 'Bagian ini dibangun setelah The Foundation berjalan lancar.', ic);
    h += '<div class="card glass">' + h2('Yang akan ada di sini') + items.map((x) => row(x[0], x[1], x[2])).join('') + '</div>';
    return h;
  }
  /* ============ PLANNING OUR LIFE ============ */
  const ITIN_KINDS = [['Perjalanan', 'transport'], ['Makan', 'makan'], ['Kegiatan', 'hiburan'], ['Menginap', 'rumah'], ['Lainnya', 'itinerary']];
  const itinIcon = (k) => (ITIN_KINDS.find((x) => x[0] === k) || ITIN_KINDS[4])[1];
  const MAINT_CATS = [['AC', 'ac'], ['Filter air', 'filter-air'], ['Mobil', 'servis-mobil'], ['Rumah', 'rumah'], ['Lainnya', 'home-maintenance']];
  const maintIcon = (c) => (MAINT_CATS.find((x) => x[0] === c) || MAINT_CATS[4])[1];
  const MAINT_EVERY = [[1, 'Setiap bulan'], [2, 'Setiap 2 bulan'], [3, 'Setiap 3 bulan'], [4, 'Setiap 4 bulan'], [6, 'Setiap 6 bulan'], [12, 'Setiap tahun'], [24, 'Setiap 2 tahun']];
  const everyLabel = (n) => (MAINT_EVERY.find((x) => x[0] === num(n)) || [0, 'Setiap ' + num(n) + ' bulan'])[1];
  const MAINT_SAMPLES = [['Servis AC', 'AC', 3], ['Ganti filter air', 'Filter air', 6], ['Servis mobil', 'Mobil', 6], ['Kuras toren air', 'Rumah', 6]];
  const PACK_PERSON = ['Baju ganti', 'Pakaian dalam', 'Baju tidur', 'Sandal', 'Sikat gigi', 'Obat pribadi'];
  const PACK_KID = ['Mainan atau buku', 'Botol minum', 'Jaket'];
  const PACK_SHARED = ['Kartu identitas dan dokumen', 'Obat-obatan keluarga', 'Charger dan power bank', 'Perlengkapan mandi', 'Handuk', 'Kantong untuk baju kotor', 'Uang tunai', 'Camilan perjalanan'];
  const SHARED = 'Bersama';
  function addMonthsDay(s, n) {
    const d = toDate(s); const day = d.getDate(); const x = new Date(d.getFullYear(), d.getMonth() + num(n), 1);
    x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return ymd(x);
  }
  const safeLink = (u) => /^https?:\/\/[^\s<>"']+$/i.test(String(u || '')) ? String(u) : '';
  const tripEnd = (tr) => tr.to && tr.to >= tr.from ? tr.to : tr.from;
  function tripDays(tr) { const out = []; let d = tr.from; let n = 0; while (d && d <= tripEnd(tr) && n < 60) { out.push(d); d = addDays(d, 1); n++; } return out; }
  function tripWhen(tr) {
    if (!tr.from) return '';
    const e = tripEnd(tr); if (e === tr.from) return fmtMid(tr.from);
    const a = toDate(tr.from), b = toDate(e);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return a.getDate() + ' sampai ' + b.getDate() + ' ' + BULAN[b.getMonth()] + ' ' + b.getFullYear();
    return fmtShort(tr.from) + ' sampai ' + fmtShort(e);
  }
  function tripState(tr, t) {
    const e = tripEnd(tr);
    if (t < tr.from) { const n = daysBetween(t, tr.from); return { k: 'soon', n: n, label: n === 1 ? 'Berangkat besok' : 'Berangkat ' + n + ' hari lagi' }; }
    if (t <= e) { const k = daysBetween(tr.from, t) + 1; return { k: 'now', n: k, label: 'Hari ke-' + k + ' dari ' + tripDays(tr).length }; }
    return { k: 'past', n: 0, label: 'Sudah selesai' };
  }
  function tripPeople(tr) {
    const f = fam(); let w = Array.isArray(tr.who) ? tr.who.slice() : [];
    if (w.indexOf('Berdua') >= 0) w = w.filter((x) => x !== 'Berdua').concat([f.A, f.B].filter(Boolean));
    if (!w.length) w = [f.A, f.B];
    return w.filter((x, i) => w.indexOf(x) === i);
  }
  const tripsOn = (day) => list('trips').filter((tr) => tr.from && day >= tr.from && day <= tripEnd(tr));
  function packOf(tr) { return list('pack').filter((x) => x.trip === tr.id); }
  function packPct(tr) { const p = packOf(tr); return p.length ? Math.round(p.filter((x) => x.done).length / p.length * 100) : 0; }
  function tripSpecial(tr) { const s = tr.special ? byId('specials', tr.special) : null; return s && !s.deleted ? s : null; }
  function tripTx(tr) { return tr.special ? list('tx').filter((x) => x.special === tr.special) : []; }
  function maintNext(m) { return m.next || (m.last ? addMonthsDay(m.last, m.every || 6) : todayStr()); }
  function planAlerts(t) {   // untuk Beranda
    const out = [];
    list('trips').forEach((tr) => {
      if (!tr.from) return; const st = tripState(tr, t);
      if (st.k === 'soon' && st.n <= 7) out.push({ s: st.n, html: row('travel', tr.name + ', ' + st.label.toLowerCase(), 'Packing ' + packPct(tr) + ' persen siap', '', 'go', ' data-v="trip/' + tr.id + '"') });
      if (st.k === 'now') { const it = list('itin').filter((x) => x.trip === tr.id && x.date === t).length; out.push({ s: -1, html: row('itinerary', tr.name + ', hari ke-' + st.n, it ? it + ' rencana hari ini' : 'Lihat itinerary hari ini', '', 'go', ' data-v="trip/' + tr.id + '"') }); }
    });
    list('maint').forEach((m) => { const nx = maintNext(m); const n = daysBetween(t, nx); if (n <= 7) out.push({ s: n, html: row(maintIcon(m.cat), m.name, fmtMid(nx) + ' · ' + relDay(n), '', 'maint-open', ' data-id="' + m.id + '"') }); });
    return out;
  }
  function planNotice() {
    if (!S.cfg || S.cfg.mode !== 'sheet' || !store.get('oldSheet', false)) return '';
    const other = S.cfg.user === fam().A ? fam().B : fam().A;
    return '<div class="notice">Sebagian catatan baru tersimpan di HP ini saja. Perbarui Code.gs di Sheet bersama ke versi 1.6.0, supaya ikut tersimpan di Sheet' + (other ? ' dan terlihat di HP ' + esc(other) : '') + '.</div>';
  }

  VIEWS.planning = function () {
    const t = todayStr();
    const trips = list('trips').filter((x) => x.from).sort((a, b) => String(a.from).localeCompare(String(b.from)));
    const coming = trips.filter((x) => tripEnd(x) >= t); const past = trips.filter((x) => tripEnd(x) < t).reverse();
    let h = head('Semua menu', 'Liburan dan rumah', 'Rencana perjalanan, agenda keluarga, dan perawatan rumah') + planNotice();
    const nx = coming[0];
    if (nx) {
      const st = tripState(nx, t); const s = tripSpecial(nx);
      h += '<a href="#trip/' + nx.id + '" style="text-decoration:none;color:#fff">' + hero(st.k === 'now' ? 'Sedang berjalan' : 'Perjalanan berikutnya', esc(nx.name), esc(tripWhen(nx) + ' · ' + st.label), 'travel',
        '<div class="pills"><span>Packing ' + packPct(nx) + ' persen</span><span>' + list('itin').filter((x) => x.trip === nx.id).length + ' rencana kegiatan</span>' + (s && num(s.amount) ? '<span>Anggaran ' + money(s.amount) + '</span>' : '') + '</div>') + '</a>';
    } else h += hero('Travel planner', 'Rencana liburan kita', 'Buat rencana perjalanan, lalu isi itinerary, packing checklist, dan anggarannya di satu tempat.', 'travel');
    // travel planner
    let tp = h2('Travel planner', 'travel', '<button data-act="trip-new">Tambah</button>');
    coming.forEach((x) => { tp += tripRow(x, t); });
    if (!coming.length) tp += '<div class="empty">Belum ada rencana perjalanan.</div><button class="btn" data-act="trip-new">Buat rencana perjalanan</button>';
    if (past.length) tp += '<details><summary class="muted" style="cursor:pointer;font-weight:700;padding:4px 0">Perjalanan yang sudah lewat (' + past.length + ')</summary>' + past.map((x) => tripRow(x, t)).join('') + '</details>';
    h += '<div class="card glass">' + tp + '</div>';
    // agenda keluarga
    const f = S.famFilter || 'Semua'; const until = addDays(t, 60); const items = [];
    list('agenda').filter((a) => FAM_CATS.indexOf(a.category) >= 0 && (f === 'Semua' || a.category === f) && a.status !== 'Batal')
      .forEach((a) => occurrences(a, t, until).forEach((d) => { if (d >= t) items.push({ on: d, a: a }); }));
    if (f === 'Semua' || f === 'Keluarga') upcomingDates(60).forEach((x) => items.push({ on: x.on, d: x.d }));
    items.sort((x, y) => x.on.localeCompare(y.on) || String(x.a && x.a.start || '').localeCompare(String(y.a && y.a.start || '')));
    S.famItems = items;
    let ak = h2('Agenda keluarga', 'agenda-keluarga', '60 hari ke depan') + chips(['Semua'].concat(FAM_CATS), f, 'fam-filter');
    items.slice(0, 10).forEach((x) => {
      const n = daysBetween(t, x.on);
      if (x.d) ak += row(x.d.kind === 'Ulang tahun pernikahan' ? 'kenangan' : 'hiburan', dateLabel(x.d, x.on), fmtMid(x.on) + ' · ' + x.d.kind, relDay(n), 'date-open', ' data-id="' + x.d.id + '"');
      else ak += row(agIcon(x.a), x.a.title, [fmtMid(x.on) + (x.a.start ? ', ' + x.a.start.replace(':', '.') : ''), x.a.location, (x.a.who || []).join(', ')].filter(Boolean).join(' · '), relDay(n), 'agenda-open', ' data-id="' + x.a.id + '" data-day="' + x.on + '"');
    });
    if (!items.length) ak += '<div class="empty">Belum ada kegiatan sekolah atau acara keluarga dalam 60 hari ke depan.</div>';
    ak += '<div class="chips"><button class="chip" data-act="agenda-new" data-cat="' + (f === 'Semua' ? 'Keluarga' : esc(f)) + '">Tambah agenda ' + (f === 'Semua' ? 'keluarga' : esc(f.toLowerCase())) + '</button>' + (items.length ? shareBtn('share-fam', 'Bagikan ke WhatsApp', '', true) : '') + '</div>';
    ak += '<div class="muted">Agenda dengan kategori Keluarga, Sekolah, dan Keluarga besar dari kalender bersama tampil di sini.</div>';
    h += '<div class="card glass">' + ak + '</div>';
    h += maintCard(t);
    return h;
  };
  function maintCard(t) {
    // home maintenance
    const ms = list('maint').map((m) => ({ m: m, nx: maintNext(m) })).sort((a, b) => a.nx.localeCompare(b.nx));
    let hm = h2('Home maintenance', 'home-maintenance', '<button data-act="maint-new">Tambah</button>');
    ms.forEach((x) => {
      const n = daysBetween(t, x.nx);
      hm += '<div class="row">' + tic(maintIcon(x.m.cat)) + '<button class="t" data-act="maint-open" data-id="' + x.m.id + '" style="text-align:left"><b>' + esc(x.m.name) + '</b><small>' + esc(everyLabel(x.m.every) + ' · berikutnya ' + fmtMid(x.nx) + ', ' + relDay(n)) + '</small></button>' +
        (n <= 14 ? '<button class="tag' + (n < 0 ? '' : ' indigo') + '" data-act="maint-done" data-id="' + x.m.id + '">Selesai</button>' : '') + '</div>';
    });
    const have = ms.map((x) => x.m.name.toLowerCase());
    const sam = MAINT_SAMPLES.map((s, i) => [s, i]).filter((x) => have.indexOf(x[0][0].toLowerCase()) < 0);
    if (!ms.length) hm += '<div class="empty">Catat perawatan rutin supaya diingatkan di Beranda saat waktunya.</div>';
    if (sam.length) hm += '<div class="chips">' + sam.map((x) => '<button class="chip" data-act="maint-sample" data-v="' + x[1] + '">' + esc(x[0][0]) + '</button>').join('') + '</div>';
    hm += '<div class="muted">Diingatkan di Beranda 7 hari sebelumnya. Saat ditandai selesai, biayanya bisa langsung tercatat di Keuangan.</div>';
    return '<div class="card glass">' + hm + '</div>';
  }
  function tripRow(x, t) {
    const st = tripState(x, t); const pk = packOf(x);
    return row('travel', x.name, [tripWhen(x), x.place, st.label].filter(Boolean).join(' · '), pk.length ? pk.filter((p) => p.done).length + ' dari ' + pk.length + ' barang' : '', 'go', ' data-v="trip/' + x.id + '"');
  }

  // ---------- Satu perjalanan
  VIEWS.trip = function () {
    const id = String(location.hash.split('/')[1] || ''); const tr = byId('trips', id);
    if (!tr || tr.deleted) return head('Liburan', 'Perjalanan tidak ditemukan', 'Mungkin sudah dihapus') + '<a class="btn" href="#planning" style="text-decoration:none;text-align:center">Kembali ke Planning</a>';
    const t = todayStr(); const st = tripState(tr, t); const tab = S.tripTab || 'Itinerary'; const s = tripSpecial(tr);
    let h = head('Liburan', tr.name, [tr.place, tripWhen(tr)].filter(Boolean).join(' · '));
    h += hero(esc(st.label), esc(tr.place || tr.name), esc(tripPeople(tr).join(', ')) + (tr.stay ? ' · Menginap di ' + esc(tr.stay) : ''), 'travel',
      '<div class="pills"><span>' + tripDays(tr).length + ' hari</span><span>Packing ' + packPct(tr) + ' persen</span>' + (s && num(s.amount) ? '<span>Terpakai ' + money(sum(tripTx(tr))) + ' dari ' + money(s.amount) + '</span>' : '') + '</div>');
    h += chips(['Itinerary', 'Packing', 'Anggaran'], tab, 'trip-tab');
    h += tab === 'Packing' ? packCards(tr) : tab === 'Anggaran' ? budgetCard(tr) : itinCards(tr);
    h += '<div class="btns"><button class="btn ghost" data-act="trip-edit" data-id="' + tr.id + '">Ubah rencana</button>' + shareBtn('trip-share', tab === 'Packing' ? 'Bagikan packing' : tab === 'Anggaran' ? 'Bagikan anggaran' : 'Bagikan itinerary', ' data-id="' + tr.id + '"') + '</div>';
    return h;
  };
  function itinCards(tr) {
    const items = list('itin').filter((x) => x.trip === tr.id); const days = tripDays(tr);
    const sortT = (a, b) => String(a.time || '99').localeCompare(String(b.time || '99'));
    let c = '';
    const link = safeLink(tr.stayLink);
    if (tr.stay || link || tr.note) c += '<div class="card glass">' + h2('Info perjalanan', 'itinerary') + (tr.stay ? '<div class="parsed"><span>Penginapan</span><span>' + esc(tr.stay) + '</span></div>' : '') +
      (link ? '<a class="chip" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer" style="align-self:flex-start;text-decoration:none">Buka link penginapan</a>' : '') + (tr.note ? '<div class="muted">' + esc(tr.note) + '</div>' : '') + '</div>';
    days.forEach((d, i) => {
      const its = items.filter((x) => x.date === d).sort(sortT);
      let card = h2('Hari ' + (i + 1) + ' · ' + fmtMid(d), i === 0 ? 'itinerary' : '', '<button data-act="itin-new" data-trip="' + tr.id + '" data-day="' + d + '">Tambah</button>');
      its.forEach((x) => { card += row(itinIcon(x.kind), (x.time ? x.time.replace(':', '.') + ' ' : '') + x.title, [x.place, x.note].filter(Boolean).join(' · '), '', 'itin-open', ' data-id="' + x.id + '"'); });
      if (!its.length) card += '<div class="empty">Belum ada rencana di hari ini.</div>';
      c += '<div class="card glass">' + card + '</div>';
    });
    const out = items.filter((x) => days.indexOf(x.date) < 0).sort((a, b) => String(a.date).localeCompare(String(b.date)) || sortT(a, b));
    if (out.length) c += '<div class="card glass">' + h2('Di luar tanggal perjalanan', '') + out.map((x) => row(itinIcon(x.kind), x.title, fmtMid(x.date) + (x.time ? ', ' + x.time.replace(':', '.') : ''), '', 'itin-open', ' data-id="' + x.id + '"')).join('') + '<div class="muted">Tanggal perjalanan sudah diubah. Buka rencananya untuk memilih hari yang baru.</div></div>';
    return c;
  }
  function packOwners(tr) { const o = tripPeople(tr).concat([SHARED]); packOf(tr).forEach((x) => { if (o.indexOf(x.owner) < 0) o.push(x.owner); }); return o; }
  function packCards(tr) {
    const items = packOf(tr); let c = '';
    if (!items.length) return '<div class="card glass">' + h2('Packing checklist', 'packing') + '<div class="empty">Belum ada daftar barang. Mulai dari daftar dasar untuk ' + esc(tripPeople(tr).join(', ')) + ', lalu tambah atau hapus sesuai kebutuhan.</div><button class="btn" data-act="pack-template" data-id="' + tr.id + '">Isi daftar dasar</button><button class="btn ghost" data-act="pack-new" data-trip="' + tr.id + '">Tambah barang sendiri</button></div>';
    packOwners(tr).forEach((o) => {
      const its = items.filter((x) => x.owner === o); if (!its.length) return;
      const done = its.filter((x) => x.done).length;
      let card = h2(o === SHARED ? 'Barang bersama' : 'Barang ' + o, 'packing', done + ' dari ' + its.length);
      card += '<div class="bar"><div class="tr"><i class="' + (role(o) === 'A' ? 'pink' : role(o) === 'B' ? 'blue' : '') + '" style="width:' + Math.round(done / its.length * 100) + '%"></i></div></div>';
      its.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(a.createdAt || a.updatedAt).localeCompare(String(b.createdAt || b.updatedAt))).forEach((x) => {
        card += '<div class="row"><button class="check' + (x.done ? ' done' : '') + '" data-act="pack-toggle" data-id="' + x.id + '" aria-label="' + (x.done ? 'Tandai belum dikemas' : 'Tandai sudah dikemas') + '">' + (x.done ? CHECK : '') + '</button><button class="t" data-act="pack-open" data-id="' + x.id + '" style="text-align:left"><b class="' + (x.done ? 'strike' : '') + '">' + esc(x.item) + '</b></button></div>';
      });
      card += '<div class="chips"><button class="chip" data-act="pack-new" data-trip="' + tr.id + '" data-owner="' + esc(o) + '">Tambah barang</button></div>';
      c += '<div class="card glass">' + card + '</div>';
    });
    const allDone = items.every((x) => x.done);
    c += '<div class="chips" style="justify-content:center">' + (allDone ? '' : '<button class="chip" data-act="pack-all" data-id="' + tr.id + '">Tandai semua sudah dikemas</button>') + '<button class="chip" data-act="pack-reset" data-id="' + tr.id + '">Kosongkan centang</button></div>';
    return c;
  }
  function budgetCard(tr) {
    const s = tripSpecial(tr); const b = s ? num(s.amount) : 0; const tx = tripTx(tr).sort((a, b2) => String(a.date).localeCompare(String(b2.date))); const used = sum(tx);
    let c = h2('Anggaran perjalanan', 'anggaran-perjalanan', b ? Math.round(used / b * 100) + ' persen' : '');
    if (b) c += bar('Terpakai', money(used) + ' dari ' + money(b), used / b * 100, used > b ? 'over' : '') + '<div class="muted">' + (used > b ? 'Lebih ' + (S.hide ? 'Rp•••••' : rupiah(used - b)) + ' dari anggaran.' : 'Sisa ' + (S.hide ? 'Rp•••••' : rupiah(b - used)) + '.') + '</div>';
    else c += '<div class="parsed"><span>Terpakai</span><span>' + money(used) + '</span></div><div class="notice indigo">Anggaran belum diisi. Ketuk Ubah rencana untuk mengisinya.</div>';
    const byCat = {}; tx.forEach((x) => { byCat[x.cat || 'Lainnya'] = (byCat[x.cat || 'Lainnya'] || 0) + num(x.amount); });
    Object.keys(byCat).sort((a, b2) => byCat[b2] - byCat[a]).forEach((k) => { c += bar(k, money(byCat[k]), byCat[k] / (used || 1) * 100); });
    c += '<button class="btn" data-act="trip-tx" data-id="' + tr.id + '">Catat pengeluaran perjalanan</button>';
    let l = h2('Catatan pengeluaran', 'laporan', tx.length + ' catatan');
    tx.forEach((x) => { l += row(catIcon(x.cat), x.note || x.cat, [fmtMid(x.date), x.cat, x.who].filter(Boolean).join(' · '), '-' + money(x.amount), 'tx-open', ' data-id="' + x.id + '"'); });
    if (!tx.length) l += '<div class="empty">Belum ada pengeluaran untuk perjalanan ini.</div>';
    l += '<div class="muted">Pengeluaran perjalanan juga masuk ke total Keuangan bulan itu, dan tampil di Anggaran acara khusus.</div>';
    return '<div class="card glass">' + c + '</div><div class="card glass">' + l + '</div>';
  }
  function tripShareText(tr, tab) {
    const L = ['*' + tr.name + '*', tripWhen(tr) + (tr.place ? ' · ' + tr.place : '')];
    if (tab === 'Packing') {
      packOwners(tr).forEach((o) => { const its = packOf(tr).filter((x) => x.owner === o); if (!its.length) return; L.push('', '*' + (o === SHARED ? 'Barang bersama' : 'Barang ' + o) + '*'); its.forEach((x) => L.push((x.done ? '✓ ' : '• ') + x.item)); });
    } else if (tab === 'Anggaran') {
      const s = tripSpecial(tr); const used = sum(tripTx(tr));
      L.push('', 'Terpakai ' + rupiah(used) + (s && num(s.amount) ? ' dari anggaran ' + rupiah(s.amount) : ''));
    } else {
      if (tr.stay) L.push('Menginap di ' + tr.stay);
      L.push('Ikut: ' + tripPeople(tr).join(', '));
      const items = list('itin').filter((x) => x.trip === tr.id);
      tripDays(tr).forEach((d, i) => {
        const its = items.filter((x) => x.date === d).sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99')));
        if (!its.length) return;
        L.push('', '*Hari ' + (i + 1) + ' · ' + fmtMid(d) + '*');
        its.forEach((x) => L.push('• ' + (x.time ? x.time.replace(':', '.') + ' ' : '') + x.title + (x.place ? ', ' + x.place : '')));
      });
    }
    return L.join('\n') + '\n\nDari everyday.';
  }

  // ---------- Form perjalanan
  function tripForm(tr) {
    const isNew = !tr; const f = fam();
    tr = tr || { id: uid('P'), name: '', place: '', from: '', to: '', who: [f.A, f.B].concat(f.kids), stay: '', stayLink: '', note: '', special: '' };
    const s = tripSpecial(tr);
    const body = '<div class="card glass">' + field('Nama perjalanan', inp('name', tr.name, 'text', 'Contoh: Liburan keluarga di Sentul')) + field('Tujuan', inp('place', tr.place, 'text', 'Contoh: Sentul, Bogor')) +
      '<div class="f2">' + field('Berangkat', inp('from', tr.from, 'date')) + field('Pulang', inp('to', tr.to, 'date')) + '</div></div>' +
      '<div class="card glass">' + field('Siapa ikut', pickHtml('who', [f.A, f.B].concat(f.kids), tripPeople(tr), true)) +
      field('Penginapan', inp('stay', tr.stay, 'text', 'Contoh: villa dengan kolam renang')) + field('Link penginapan', inp('stayLink', tr.stayLink, 'url', 'Link pemesanan atau lokasi peta')) + '</div>' +
      '<div class="card glass">' + field('Anggaran perjalanan', inp('amount', s && num(s.amount) ? num(s.amount).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) +
      field('Catatan', area('note', tr.note, 'Contoh: berangkat setelah Subuh supaya tidak macet')) + '</div>' +
      '<div class="muted">Hari-hari perjalanan tampil di kalender bersama. Anggarannya terhubung ke Keuangan sebagai anggaran acara khusus.</div>' +
      '<button class="btn" data-act="trip-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="trip-del">Hapus perjalanan</button>' : '');
    openSheet(isNew ? 'Rencana perjalanan baru' : 'Ubah rencana', body, (r) => { r.dataset.id = tr.id; moneyInput(r, 'amount'); });
    S.formTrip = tr;
  }
  function itinForm(x, tripId, day) {
    const tr = byId('trips', x ? x.trip : tripId); if (!tr) return;
    const isNew = !x; x = x || { id: uid('I'), trip: tr.id, date: day || tr.from, time: '', title: '', kind: 'Kegiatan', place: '', link: '', note: '' };
    const days = tripDays(tr).map((d, i) => [d, 'Hari ' + (i + 1) + ' · ' + fmtMid(d)]);
    if (x.date && !days.some((d) => d[0] === x.date)) days.push([x.date, fmtMid(x.date)]);
    const link = safeLink(x.link);
    const body = field('Rencana', inp('title', x.title, 'text', 'Contoh: Berangkat dari rumah')) + field('Jenis', pickHtml('kind', ITIN_KINDS.map((k) => k[0]), x.kind)) +
      '<div class="f2">' + field('Hari', sel('date', days, x.date)) + field('Jam', inp('time', x.time, 'time')) + '</div>' +
      field('Tempat', inp('place', x.place, 'text', 'Contoh: Taman Safari, Cisarua')) + field('Link', inp('link', x.link, 'url', 'Lokasi peta, tiket, atau reservasi')) +
      (link ? '<a class="chip" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer" style="align-self:flex-start;text-decoration:none">Buka link</a>' : '') +
      field('Catatan', area('note', x.note, 'Contoh: bawa baju renang')) +
      '<button class="btn" data-act="itin-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="itin-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah rencana' : 'Ubah rencana', body, (r) => { r.dataset.id = x.id; if (isNew) setTimeout(() => { const el = $('[name="title"]', r); if (el) el.focus(); }, 200); });
    S.formItin = x;
  }
  function packForm(x, tripId, owner) {
    const tr = byId('trips', x ? x.trip : tripId); if (!tr) return;
    const isNew = !x; x = x || { id: '', trip: tr.id, owner: owner || SHARED, item: '', done: false };
    const body = field(isNew ? 'Barang' : 'Nama barang', isNew ? area('item', '', 'Contoh: baju renang, kacamata renang, topi') : inp('item', x.item)) +
      (isNew ? '<div class="muted">Pisahkan dengan koma atau baris baru untuk menambah beberapa barang sekaligus.</div>' : '') +
      field('Milik', pickHtml('owner', packOwners(tr), x.owner)) +
      '<button class="btn" data-act="pack-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="pack-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah barang' : 'Ubah barang', body, (r) => { if (isNew) setTimeout(() => { const el = $('[name="item"]', r); if (el) el.focus(); }, 200); });
    S.formPack = x;
  }
  function maintForm(m, sample) {
    const isNew = !m;
    m = m || { id: uid('R'), name: sample ? sample[0] : '', cat: sample ? sample[1] : 'Rumah', every: sample ? sample[2] : 6, last: '', next: '', cost: '', vendor: '', note: '' };
    const body = field('Nama perawatan', inp('name', m.name, 'text', 'Contoh: Servis AC kamar')) + field('Jenis', pickHtml('cat', MAINT_CATS.map((c) => c[0]), m.cat)) +
      field('Seberapa sering', sel('every', MAINT_EVERY, num(m.every) || 6)) +
      '<div class="f2">' + field('Terakhir dikerjakan', inp('last', m.last, 'date')) + field('Jadwal berikutnya', inp('next', m.next, 'date')) + '</div>' +
      '<div class="muted">Kalau jadwal berikutnya dikosongkan, everyday. menghitungnya dari tanggal terakhir dikerjakan.</div>' +
      '<div class="f2">' + field('Biaya biasanya', inp('cost', m.cost ? num(m.cost).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) + field('Bengkel atau teknisi', inp('vendor', m.vendor, 'text', 'Nama atau nomor')) + '</div>' +
      field('Catatan', area('note', m.note, 'Contoh: AC kamar anak dan ruang tamu')) +
      '<button class="btn" data-act="maint-save">Simpan</button>' + (!isNew ? '<div class="btns"><button class="btn ghost" data-act="maint-done" data-id="' + m.id + '">Sudah dikerjakan</button><button class="btn danger" data-act="maint-del">Hapus</button></div>' : '');
    openSheet(isNew ? 'Tambah perawatan rutin' : m.name, body, (r) => { r.dataset.id = m.id; moneyInput(r, 'cost'); });
    S.formMaint = m;
  }
  function maintDoneForm(m) {
    const body = '<div class="notice indigo">' + esc(m.name) + ' ditandai selesai. Jadwal berikutnya dihitung ' + esc(everyLabel(m.every).toLowerCase()) + ' dari tanggal ini.</div>' +
      field('Tanggal dikerjakan', inp('date', todayStr(), 'date')) + field('Biaya kali ini', inp('amount', m.cost ? num(m.cost).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) +
      field('Dibayar oleh', pickHtml('who', WHO(), S.cfg.user)) +
      '<label class="row" style="gap:10px"><input type="checkbox" name="record" checked style="width:20px;height:20px"> <span class="t"><b>Catat biayanya di Keuangan</b><small>Kategori ' + (m.cat === 'Mobil' ? 'Perawatan mobil' : 'Rumah') + '</small></span></label>' +
      '<button class="btn" data-act="maint-done-save">Simpan</button>';
    openSheet('Sudah dikerjakan', body, (r) => { moneyInput(r, 'amount'); });
    S.formMaint = m;
  }
  function kcalTarget(w) { const r = setting('kcal', null); const v = r && r.targets && typeof r.targets === 'object' ? num(r.targets[w]) : 0; return v || (role(w) === 'B' ? 2200 : 1800); }
  function mealsOf(w, day) { return list('meals').filter((m) => m.who === w && m.date === day); }
  function kcalOf(w, day) { return Math.round(mealsOf(w, day).reduce((a, m) => a + num(m.kcal), 0)); }
  function journalTab() {
    const day = S.mealDay || todayStr();
    let h = '';
    h += '<div class="chips" style="justify-content:space-between;align-items:center"><button class="chip" data-act="meal-day" data-v="-1">‹ Sebelumnya</button><b style="font-size:15px">' + (day === todayStr() ? 'Hari ini' : fmtMid(day)) + '</b><button class="chip" data-act="meal-day" data-v="1"' + (day >= todayStr() ? ' disabled style="opacity:.4"' : '') + '>Berikutnya ›</button></div>';
    let mj = h2('Meal journal', 'meal-journal', '<button data-act="meal-new" data-day="' + day + '">Tambah</button>');
    mj += '<div class="' + (duo() ? 'grid2' : '') + '">' + adults().map((w) => {
      const k = kcalOf(w, day), tg = kcalTarget(w);
      return '<div style="border-radius:20px;padding:12px;background:' + (role(w) === 'A' ? 'rgba(248,201,215,.35)' : 'rgba(169,200,246,.35)') + ';display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:center;gap:6px"><span class="av ' + (role(w) === 'B' ? 'F' : 'P') + '" style="width:26px;height:26px;font-size:11px">' + esc(w.charAt(0)) + '</span><b style="font-size:14px">' + esc(w) + '</b></div>' +
        '<b style="font-size:20px;color:' + (role(w) === 'A' ? '#A8406A' : '#2B6FD6') + '">' + k.toLocaleString('id-ID') + '</b><small class="muted">dari target ' + tg.toLocaleString('id-ID') + ' kalori</small><div class="bar"><div class="tr"><i class="' + (k > tg ? 'over' : role(w) === 'A' ? 'pink' : 'blue') + '" style="width:' + Math.min(100, k / tg * 100) + '%"></i></div></div></div>';
    }).join('') + '</div>';
    SLOTS.forEach((sl) => {
      const ms = list('meals').filter((m) => m.date === day && m.slot === sl);
      if (!ms.length) return;
      mj += '<div class="muted" style="font-weight:700;margin-top:4px">' + sl + '</div>';
      ms.forEach((m) => { mj += row(SLOT_ICON[sl], m.name + (num(m.qty) && num(m.qty) !== 1 ? ' × ' + String(m.qty).replace('.', ',') : ''), [m.portion, m.who].filter(Boolean).join(' · '), Math.round(num(m.kcal)).toLocaleString('id-ID') + ' kalori', 'meal-open', ' data-id="' + m.id + '"'); });
    });
    if (!list('meals').some((m) => m.date === day)) mj += '<div class="empty">Belum ada catatan makan. Ketuk Tambah, lalu cari dari ' + FOODS.length.toLocaleString('id-ID') + ' makanan dan minuman.</div>';
    mj += '<div class="chips"><button class="chip" data-act="meal-new" data-day="' + day + '">Tambah makanan</button>' + (list('meals').some((m) => m.date === day) ? shareBtn('share-meals', 'Bagikan ke WhatsApp', ' data-day="' + day + '"', true) : '') + '</div>';
    mj += '<div class="muted">Kalori dihitung dari Everyday Food Master Database dan daftar hidangan sehari-hari, sebagai perkiraan. Target kalori bisa diubah di Pengaturan.</div>';
    h += '<div class="card glass">' + mj + '</div>';
    return h;
  };
  /* ============ LIVING WELL ============ */
  const LIV_TABS = ['Jurnal makan', 'Meal planner', 'Belanja', 'Olahraga', 'Kebiasaan'];
  const PLAN_SLOTS = ['Sarapan', 'Makan siang', 'Makan malam', 'Camilan'];
  const GROC_CATS = [['Sayur dan buah', 'grocery'], ['Lauk', 'makan'], ['Bumbu dan bahan dapur', 'dapur'], ['Minuman dan camilan', 'meal-journal'], ['Kebutuhan rumah', 'rumah'], ['Lainnya', 'lainnya']];
  const GROC_WORDS = {
    'Lauk': /ayam|daging|sapi|kambing|ikan|udang|cumi|kerang|telur|tahu|tempe|bakso|sosis|nugget|kornet|teri|lele|tongkol|salmon|dori/,
    'Sayur dan buah': /bayam|kangkung|wortel|kentang|tomat|timun|mentimun|brokoli|sawi|buncis|jagung|labu|terong|kol\b|kubis|selada|tauge|toge|jamur|pisang|apel|jeruk|mangga|semangka|pepaya|melon|anggur|alpukat|nanas|stroberi|buah|sayur|daun bawang|seledri|pakcoy|kacang panjang/,
    'Bumbu dan bahan dapur': /bawang|cabai|cabe|garam|gula|merica|lada|kecap|saus|saos|minyak|santan|kunyit|jahe|lengkuas|serai|sereh|daun salam|daun jeruk|tepung|beras|mi\b|mie|bihun|pasta|kaldu|penyedap|ketumbar|kemiri|terasi|margarin|mentega|cuka/,
    'Minuman dan camilan': /susu|kopi|teh|jus|sirup|roti|biskuit|keju|yogurt|yoghurt|sereal|camilan|keripik|cokelat|coklat|air mineral|madu/,
    'Kebutuhan rumah': /sabun|sampo|shampo|pasta gigi|sikat|tisu|tissue|deterjen|pewangi|pembersih|popok|pembalut|kantong sampah|plastik|baterai|lampu/
  };
  function grocGuess(s) { s = String(s || '').toLowerCase(); for (const k in GROC_WORDS) if (GROC_WORDS[k].test(s)) return k; return 'Lainnya'; }
  const grocIcon = (c) => (GROC_CATS.find((x) => x[0] === c) || GROC_CATS[5])[1];
  const EX_KINDS = ['Jalan kaki', 'Lari', 'Bersepeda', 'Renang', 'Senam', 'Yoga', 'Gym', 'Badminton', 'Sepak bola', 'Lainnya'];
  const HABIT_SAMPLES = ['Minum 8 gelas air', 'Tidur sebelum jam 10 malam', 'Membaca 15 menit', 'Jalan kaki 30 menit', 'Tanpa gawai sebelum tidur'];
  const mondayOf = (s) => addDays(s, -((toDate(s).getDay() + 6) % 7));
  function weekLabel(mon) { const e = addDays(mon, 6); const a = toDate(mon), b = toDate(e); return a.getMonth() === b.getMonth() ? a.getDate() + ' sampai ' + b.getDate() + ' ' + BULAN[b.getMonth()] : a.getDate() + ' ' + BULAN[a.getMonth()] + ' sampai ' + b.getDate() + ' ' + BULAN[b.getMonth()]; }
  const people = () => [fam().A, fam().B].concat(fam().kids);
  function exTarget(w) { const r = setting('exercise', null); const v = r && r.targets && typeof r.targets === 'object' ? num(r.targets[w]) : 0; return v || 150; }
  const exWeek = (w, mon) => list('exercise').filter((x) => x.who === w && x.date >= mon && x.date <= addDays(mon, 6)).reduce((a, x) => a + num(x.minutes), 0);
  const logId = (h, d, w) => 'L' + h + '_' + d.replace(/-/g, '') + '_' + window.AKHash.sha256(String(w)).slice(0, 8);
  const habitDone = (h, d, w) => { const l = byId('habitlog', logId(h.id, d, w)); return !!(l && !l.deleted && l.done); };
  function streak(h, w) { let d = todayStr(); if (!habitDone(h, d, w)) d = addDays(d, -1); let n = 0; while (n < 400 && habitDone(h, d, w)) { n++; d = addDays(d, -1); } return n; }
  const planOf = (d, sl) => list('plan').filter((x) => x.date === d && (!sl || x.slot === sl));

  VIEWS.living = function () {
    const tab = LIV_TABS.indexOf(S.livTab) >= 0 ? S.livTab : 'Jurnal makan';
    let h = head('everyday.', 'Makan dan sehat', 'Makan, olahraga, dan kebiasaan baik kita') + planNotice();
    h += chips(LIV_TABS, tab, 'liv-tab');
    h += tab === 'Meal planner' ? planTab() : tab === 'Belanja' ? groceryTab() : tab === 'Olahraga' ? exerciseTab() : tab === 'Kebiasaan' ? habitTab() : journalTab();
    return h;
  };

  // ---------- Weekly meal planner
  function planTab() {
    const t = todayStr(); const mon = S.planWeek || mondayOf(t);
    let h = '<div class="chips" style="justify-content:space-between;align-items:center"><button class="chip" data-act="plan-week" data-v="-7">‹ Sebelumnya</button><b style="font-size:15px">' + esc(weekLabel(mon)) + '</b><button class="chip" data-act="plan-week" data-v="7">Berikutnya ›</button></div>';
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i); const items = planOf(d);
      let c = h2(fmtMid(d) + (d === t ? ', hari ini' : ''), i === 0 ? 'meal-planner' : '', '<button data-act="plan-new" data-day="' + d + '">Tambah</button>');
      PLAN_SLOTS.forEach((sl) => planOf(d, sl).forEach((x) => { c += row(SLOT_ICON[sl], x.menu, [sl, x.bahan ? 'Bahan: ' + x.bahan : '', x.note].filter(Boolean).join(' · '), '', 'plan-open', ' data-id="' + x.id + '"'); }));
      if (!items.length) c += '<div class="chips">' + ['Sarapan', 'Makan siang', 'Makan malam'].map((sl) => '<button class="chip" data-act="plan-new" data-day="' + d + '" data-slot="' + sl + '">' + sl + '</button>').join('') + '</div>';
      h += '<div class="card glass' + (d === t ? '' : '') + '">' + c + '</div>';
    }
    const has = list('plan').some((x) => x.date >= mon && x.date <= addDays(mon, 6));
    h += '<div class="chips" style="justify-content:center"><button class="chip" data-act="plan-copy">Salin menu minggu sebelumnya</button>' + (has ? '<button class="chip" data-act="plan-to-grocery">Bahan ke daftar belanja</button>' + shareBtn('share-plan', 'Bagikan ke WhatsApp', '', true) : '') + '</div>';
    h += '<div class="muted" style="text-align:center">Isi bahan di setiap menu, lalu kirim ke daftar belanja dengan satu ketukan.</div>';
    return h;
  }
  function planForm(x, day, slot) {
    const isNew = !x; const mon = mondayOf(x ? x.date : day || todayStr());
    x = x || { id: uid('W'), date: day || todayStr(), slot: slot || 'Makan malam', menu: '', bahan: '', note: '' };
    const days = []; for (let i = 0; i < 7; i++) { const d = addDays(mon, i); days.push([d, fmtMid(d)]); }
    const body = '<div class="f"><label>Menu</label><input class="in" name="menu" type="search" placeholder="Contoh: soto ayam, sop ayam dan perkedel" autocomplete="off" value="' + esc(x.menu) + '"><div class="muted" id="plan-food-hint">' + (x.foodId ? 'Dari daftar makanan, kira-kira ' + num(x.kcal).toLocaleString('id-ID') + ' kalori per porsi' : 'Ketik untuk mencari dari ' + FOODS.length.toLocaleString('id-ID') + ' makanan, atau tulis menu sendiri') + '</div></div>' +
      '<div id="plan-food-list" style="display:flex;flex-direction:column;gap:8px"></div>' + field('Waktu makan', pickHtml('slot', PLAN_SLOTS, x.slot)) +
      field('Hari', sel('date', days, x.date)) + field('Bahan yang perlu dibeli', area('bahan', x.bahan, 'Contoh: ayam, wortel, kentang, seledri')) +
      '<div class="muted">Pisahkan bahan dengan koma. Bahan bisa dikirim ke daftar belanja dari halaman Meal planner.</div>' + field('Catatan', inp('note', x.note, 'text', 'Contoh: masak sore')) +
      '<button class="btn" data-act="plan-save">Simpan</button>' + (!isNew ? '<div class="btns"><button class="btn ghost" data-act="plan-eat">Catat ke jurnal makan</button><button class="btn danger" data-act="plan-del">Hapus</button></div>' : '');
    S.formPlan = x;
    openSheet(isNew ? 'Tambah menu' : 'Ubah menu', body, (r) => {
      const q = $('[name="menu"]', r);
      q.addEventListener('input', () => {
        S.formPlan.foodId = ''; S.formPlan.kcal = '';
        $('#plan-food-hint', r).textContent = 'Ketik untuk mencari dari ' + FOODS.length.toLocaleString('id-ID') + ' makanan, atau tulis menu sendiri';
        const res = findFoods(q.value.trim()).slice(0, 6);
        $('#plan-food-list', r).innerHTML = res.map((f) => '<button class="row glass" style="border-radius:18px;padding:10px" data-act="plan-food" data-id="' + esc(f.id) + '">' + tic(/minum/i.test(f.cat) ? 'air' : /buah|sayur/i.test(f.cat) ? 'grocery' : 'makan', 36) + '<span class="t"><b>' + esc(f.name) + '</b><small>' + esc(f.opts[0].label) + ' · ' + esc(f.cat) + '</small></span><span class="amt">' + Math.round(f.k100 * f.opts[0].g / 100) + ' kalori</span></button>').join('');
      });
      if (isNew) setTimeout(() => { if (q.isConnected) q.focus(); }, 200);
    });
  }
  function planText(mon) {
    const L = ['*Menu ' + weekLabel(mon) + '*'];
    for (let i = 0; i < 7; i++) { const d = addDays(mon, i); const its = planOf(d); if (!its.length) continue; L.push('', '*' + fmtMid(d) + '*'); PLAN_SLOTS.forEach((sl) => planOf(d, sl).forEach((x) => L.push('• ' + sl + ': ' + x.menu))); }
    return L.join('\n') + '\n\nDari everyday.';
  }

  // ---------- Grocery list
  function groceryTab() {
    const items = list('grocery').filter((x) => !x.bought); const inCart = items.filter((x) => x.done).length;
    let c = h2('Daftar belanja', 'grocery', inCart + ' dari ' + items.length + ' sudah dibeli');
    GROC_CATS.forEach((g) => {
      const its = items.filter((x) => (GROC_CATS.some((k) => k[0] === x.cat) ? x.cat : 'Lainnya') === g[0]).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(a.item).localeCompare(String(b.item)));
      if (!its.length) return;
      c += '<div class="muted" style="font-weight:700;margin-top:4px">' + esc(g[0]) + '</div>';
      its.forEach((x) => { c += '<div class="row"><button class="check' + (x.done ? ' done' : '') + '" data-act="grocery-toggle" data-id="' + x.id + '" aria-label="' + (x.done ? 'Tandai belum dibeli' : 'Tandai sudah dibeli') + '">' + (x.done ? CHECK : '') + '</button><button class="t" data-act="grocery-open" data-id="' + x.id + '" style="text-align:left"><b class="' + (x.done ? 'strike' : '') + '">' + esc(x.item) + '</b>' + (x.qty ? '<small>' + esc(x.qty) + '</small>' : '') + '</button></div>'; });
    });
    if (!items.length) c += '<div class="empty">Daftar belanja kosong. Tambah barang, atau ambil bahan dari meal planner.</div>';
    c += '<div class="chips"><button class="chip" data-act="grocery-new">Tambah barang</button><button class="chip" data-act="plan-to-grocery">Bahan dari meal planner</button>' + (items.length ? shareBtn('share-grocery', 'Bagikan ke WhatsApp', '', true) : '') + '</div>';
    if (inCart) c += '<button class="btn" data-act="grocery-checkout">Selesai belanja dan catat pengeluaran</button>';
    let hi = '';
    const past = list('tx').filter((x) => x.source === 'Belanja').sort((a, b) => String(b.date + b.updatedAt).localeCompare(String(a.date + a.updatedAt))).slice(0, 5);
    if (past.length) hi = '<div class="card glass">' + h2('Belanja terakhir', 'laporan') + past.map((x) => row('dapur', x.note || 'Belanja', [fmtMid(x.date), x.who, x.wallet].filter(Boolean).join(' · '), '-' + money(x.amount), 'tx-open', ' data-id="' + x.id + '"')).join('') + '</div>';
    return '<div class="card glass">' + c + '</div>' + hi;
  }
  function groceryForm(x) {
    const isNew = !x; x = x || { id: '', item: '', qty: '', cat: '', done: false };
    const body = field(isNew ? 'Barang' : 'Nama barang', isNew ? area('item', '', 'Contoh: telur, bayam, minyak goreng') : inp('item', x.item)) +
      (isNew ? '<div class="muted">Pisahkan dengan koma atau baris baru untuk menambah beberapa barang sekaligus.</div>' : '') +
      field('Jumlah', inp('qty', x.qty, 'text', 'Contoh: 1 kilogram, 2 ikat')) +
      field('Kelompok', sel('cat', [['', 'Pilih otomatis']].concat(GROC_CATS.map((g) => g[0])), x.cat)) +
      '<button class="btn" data-act="grocery-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="grocery-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah ke daftar belanja' : 'Ubah barang', body, (r) => { if (isNew) setTimeout(() => { const el = $('[name="item"]', r); if (el) el.focus(); }, 200); });
    S.formGroc = x;
  }
  function addGroceries(names, qty, cat) {
    const open = list('grocery').filter((x) => !x.bought).map((x) => String(x.item).toLowerCase());
    let n = 0;
    names.forEach((nm, i) => { const k = nm.toLowerCase(); if (open.indexOf(k) >= 0) return; open.push(k); save('grocery', { id: uid('B') + i, item: nm, qty: names.length === 1 ? qty || '' : '', cat: cat || grocGuess(nm), done: false, bought: '', createdAt: nowIso() }); n++; });
    return n;
  }
  function checkoutForm() {
    const its = list('grocery').filter((x) => !x.bought && x.done);
    const body = '<div class="notice indigo">' + its.length + ' barang yang sudah dicentang dipindah ke riwayat belanja. Barang yang belum dicentang tetap di daftar.</div>' +
      '<div class="card glass" style="text-align:center"><div class="f"><label>Total belanja</label><input class="amount" name="amount" inputmode="numeric" placeholder="Rp0"></div></div>' +
      field('Toko', inp('store', '', 'text', 'Contoh: pasar, supermarket, aplikasi belanja')) + field('Dibayar oleh', pickHtml('who', WHO(), S.cfg.user)) +
      '<div class="f2">' + field('Tanggal', inp('date', todayStr(), 'date')) + field('Dompet', sel('wallet', WALLETS(), DW())) + '</div>' +
      '<div class="muted">Tercatat di Keuangan dengan kategori Dapur. Kosongkan total kalau tidak mau mencatat pengeluaran.</div>' +
      '<button class="btn" data-act="grocery-checkout-save">Simpan</button>';
    openSheet('Selesai belanja', body, (r) => { moneyInput(r, 'amount'); });
  }

  // ---------- Exercise journal
  function exerciseTab() {
    const t = todayStr(); const mon = mondayOf(t);
    let c = h2('Olahraga minggu ini', 'exercise', esc(weekLabel(mon)));
    const who = adults().concat(fam().kids.filter((k) => exWeek(k, mon) > 0));
    who.forEach((w) => { const m = exWeek(w, mon); const tg = exTarget(w); c += bar(w, m + ' dari ' + tg + ' menit', m / tg * 100, role(w) === 'A' ? 'pink' : role(w) === 'B' ? 'blue' : ''); });
    c += '<div class="muted">Saran umum untuk orang dewasa: 150 menit aktivitas fisik sedang setiap minggu. Target bisa diubah.</div>';
    c += '<div class="chips"><button class="chip" data-act="ex-new">Catat olahraga</button><button class="chip" data-act="ex-target">Ubah target</button>' + shareBtn('share-ex', 'Bagikan ke WhatsApp', '', true) + '</div>';
    const recent = list('exercise').filter((x) => x.date >= addDays(t, -20)).sort((a, b) => String(b.date + b.updatedAt).localeCompare(String(a.date + a.updatedAt)));
    let l = h2('Catatan olahraga', 'laporan', '3 minggu terakhir'); let last = '';
    recent.forEach((x) => { if (x.date !== last) { l += '<div class="muted" style="font-weight:700;margin-top:4px">' + fmtMid(x.date) + '</div>'; last = x.date; } l += row('exercise', x.kind + ', ' + num(x.minutes) + ' menit', [x.who, x.note].filter(Boolean).join(' · '), '', 'ex-open', ' data-id="' + x.id + '"'); });
    if (!recent.length) l += '<div class="empty">Belum ada catatan olahraga.</div>';
    return '<div class="card glass">' + c + '</div><div class="card glass">' + l + '</div>';
  }
  function exForm(x) {
    const isNew = !x; x = x || { id: '', who: S.cfg.user, kind: 'Jalan kaki', minutes: 30, date: todayStr(), note: '' };
    const body = (isNew ? whoFold(people(), [x.who], false) : field('Siapa', '<div class="pick"><button type="button" class="on ' + role(x.who) + '">' + esc(x.who) + '</button></div>')) +
      field('Jenis olahraga', pickHtml('kind', EX_KINDS, x.kind)) +
      '<div class="f2">' + field('Durasi dalam menit', inp('minutes', x.minutes, 'text', '30', ' inputmode="numeric"')) + field('Tanggal', inp('date', x.date, 'date')) + '</div>' +
      '<div class="chips">' + [15, 30, 45, 60].map((m) => '<button class="chip" data-act="ex-min" data-v="' + m + '">' + m + ' menit</button>').join('') + '</div>' +
      field('Catatan', inp('note', x.note, 'text', 'Contoh: keliling kompleks bersama anak-anak')) +
      '<button class="btn" data-act="ex-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="ex-del">Hapus</button>' : '');
    openSheet(isNew ? 'Catat olahraga' : 'Ubah catatan olahraga', body);
    S.formEx = x;
  }

  // ---------- Habit tracker
  function habitTab() {
    const t = todayStr(); const hs = list('habits').sort((a, b) => String(a.createdAt || a.updatedAt).localeCompare(String(b.createdAt || b.updatedAt)));
    let total = 0, done = 0;
    let c = '';
    hs.forEach((hb) => {
      const ws = (Array.isArray(hb.who) && hb.who.length ? hb.who : [S.cfg.user]);
      ws.forEach((w) => {
        total++; const ok = habitDone(hb, t, w); if (ok) done++;
        let dots = ''; for (let i = 6; i >= 0; i--) { const d = addDays(t, -i); dots += '<i title="' + esc(fmtMid(d)) + '" style="width:9px;height:9px;border-radius:50%;display:inline-block;background:' + (habitDone(hb, d, w) ? (COLOR[role(w)] || COLOR.Both) : 'rgba(91,99,230,.15)') + '"></i>'; }
        const s = streak(hb, w);
        c += '<div class="row"><button class="check' + (ok ? ' done' : '') + '" data-act="habit-toggle" data-id="' + hb.id + '" data-w="' + esc(w) + '" aria-label="' + (ok ? 'Tandai belum' : 'Tandai selesai') + '">' + (ok ? CHECK : '') + '</button><button class="t" data-act="habit-open" data-id="' + hb.id + '" style="text-align:left"><b>' + esc(hb.name) + '</b><small>' + esc(w + (s ? ' · ' + s + ' hari berturut-turut' : '')) + '</small><span style="display:flex;gap:4px;margin-top:4px">' + dots + '</span></button>' + who(w) + '</div>';
      });
    });
    let head2 = h2('Kebiasaan hari ini', 'habit', total ? done + ' dari ' + total : '');
    if (total) head2 += '<div class="bar"><div class="tr"><i style="width:' + Math.round(done / total * 100) + '%"></i></div></div>';
    if (!hs.length) c += '<div class="empty">Pilih kebiasaan baik yang ingin dijaga bersama, lalu centang setiap hari.</div>';
    const have = hs.map((x) => String(x.name).toLowerCase()); const sam = HABIT_SAMPLES.filter((x) => have.indexOf(x.toLowerCase()) < 0);
    c += (sam.length ? '<div class="chips">' + sam.map((x, i) => '<button class="chip" data-act="habit-sample" data-v="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' : '') +
      '<div class="chips"><button class="chip" data-act="habit-new">Tambah kebiasaan</button></div><div class="muted">Titik berwarna menunjukkan 7 hari terakhir.</div>';
    return '<div class="card glass">' + head2 + c + '</div>';
  }
  function habitForm(hb, name) {
    const isNew = !hb; hb = hb || { id: uid('H'), name: name || '', who: [S.cfg.user], createdAt: nowIso() };
    const body = field('Kebiasaan', inp('name', hb.name, 'text', 'Contoh: minum 8 gelas air')) + whoFold(people(), hb.who || [S.cfg.user], !isNew && !((hb.who || []).length === 1 && hb.who[0] === S.cfg.user)) +
      '<div class="muted">Setiap orang mencentang kebiasaannya sendiri. Kebiasaan anak bisa dicentang oleh orang tua.</div>' +
      '<button class="btn" data-act="habit-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="habit-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah kebiasaan' : 'Ubah kebiasaan', body);
    S.formHabit = hb;
  }
  /* ============ CREATING OUR STORY ============ */
  const GOAL_KINDS = [['Tabungan anak', 'tabungan-anak'], ['Tabungan keluarga', 'family-goals'], ['Dana darurat', 'dana-darurat'], ['Impian', 'impian']];
  const goalIcon = (k) => (GOAL_KINDS.find((x) => x[0] === k) || GOAL_KINDS[1])[1];
  const MOODS = ['Senang', 'Bersyukur', 'Biasa saja', 'Lelah', 'Sedih'];
  const goalSaved = (g) => list('saves').filter((s) => s.goal === g.id).reduce((a, s) => a + num(s.amount), 0);
  function goalPace(g) {
    const left = Math.max(0, num(g.target) - goalSaved(g)); if (!g.due || !left) return '';
    const t = todayStr(); if (g.due <= t) return 'Tanggal targetnya sudah lewat.';
    const months = Math.max(1, Math.ceil(daysBetween(t, g.due) / 30.5));
    return 'Perlu sekitar ' + (S.hide ? 'Rp•••••' : rupiah(Math.ceil(left / months / 1000) * 1000)) + ' per bulan sampai ' + fmtShort(g.due) + '.';
  }
  const isPhotoId = (id) => /^[A-Za-z0-9_-]{8,80}$/.test(String(id || ''));

  // ---------- Foto memories (di Drive bersama lewat Code.gs, salinan disimpan di HP)
  const photoUrls = {};
  function b64big(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  async function photoCache() { return window.caches ? caches.open('everyday-foto') : null; }
  const photoKey = (id) => new URL('foto/' + id, location.href).href;
  async function photoBlob(id) {
    const c = await photoCache();
    if (c) { const hit = await c.match(photoKey(id)); if (hit) return hit.blob(); }
    if (String(id).indexOf('local-') === 0 || !S.cfg || S.cfg.mode !== 'sheet') return null;
    const res = await api('foto', { id: id });
    const bin = unb64(res.data); const blob = new Blob([bin], { type: res.mime || 'image/jpeg' });
    if (c) await c.put(photoKey(id), new Response(blob, { headers: { 'Content-Type': blob.type } }));
    return blob;
  }
  function hydratePhotos() {
    $$('img[data-photo]:not([src])').forEach(async (img) => {
      const id = img.dataset.photo; if (!isPhotoId(id)) return;
      if (photoUrls[id]) { img.src = photoUrls[id]; return; }
      img.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
      try { const b = await photoBlob(id); if (b) { photoUrls[id] = URL.createObjectURL(b); img.src = photoUrls[id]; } else img.alt = 'Foto belum tersedia'; }
      catch (e) { img.alt = 'Foto belum bisa dimuat'; }
    });
  }
  function shrinkPhoto(file) {
    return new Promise((ok, no) => {
      const im = new Image(); const u = URL.createObjectURL(file);
      im.onload = () => {
        const max = 1280; let w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, max / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
        cv.toBlob((b) => b ? ok(b) : no(new Error('foto')), 'image/jpeg', 0.8);
      };
      im.onerror = () => { URL.revokeObjectURL(u); no(new Error('foto')); };
      im.src = u;
    });
  }
  async function uploadPhoto(file) {
    const blob = await shrinkPhoto(file); let id;
    if (S.cfg.mode === 'sheet') { const res = await api('foto-unggah', { mime: 'image/jpeg', data: b64big(await blob.arrayBuffer()) }); id = res.id; }
    else id = 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const c = await photoCache(); if (c) await c.put(photoKey(id), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
    photoUrls[id] = URL.createObjectURL(blob);
    return id;
  }
  const photoImg = (id, size) => isPhotoId(id) ? '<img data-photo="' + esc(id) + '" alt="Foto memories" style="width:' + (size || 96) + 'px;height:' + (size || 96) + 'px;object-fit:cover;border-radius:16px;flex:none;background:rgba(91,99,230,.08)">' : '';

  // ---------- Jurnal pribadi: hanya di HP ini, terkunci dengan PIN
  async function pinKey(pin, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function aesEnc(key, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64big(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, bytes)); }
  async function aesDec(key, s) { const p = String(s).split('.'); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[0]) }, key, unb64(p[1]))); }
  async function jUnlock(pin) {
    let v = store.get('jvault', null);
    if (!v) {
      const raw = crypto.getRandomValues(new Uint8Array(32)); const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      v = { salt: salt, wrap: await aesEnc(await pinKey(pin, salt), raw) }; store.set('jvault', v);
    }
    const raw = await aesDec(await pinKey(pin, v.salt), v.wrap);
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  async function jRewrap(oldPin, newPin) {
    const v = store.get('jvault', null); if (!v) return true;
    try { const raw = await aesDec(await pinKey(oldPin, v.salt), v.wrap); const salt = b64(crypto.getRandomValues(new Uint8Array(16))); store.set('jvault', { salt: salt, wrap: await aesEnc(await pinKey(newPin, salt), raw) }); return true; }
    catch (e) { return false; }
  }
  async function jRead() { const s = store.get('journal', ''); if (!s) return []; return JSON.parse(new TextDecoder().decode(await aesDec(S.jKey, s))); }
  async function jWrite() { store.set('journal', await aesEnc(S.jKey, new TextEncoder().encode(JSON.stringify(S.journal || [])))); }
  function jLock() { S.jKey = null; S.journal = null; }

  // ---------- Smart assistant: saran otomatis dari data kita, dihitung di HP ini
  function insights() {
    const t = todayStr(); const m = ym(t); const out = []; const d0 = toDate(t);
    const dim = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(); const frac = d0.getDate() / dim;
    const spent = sum(txMonth(m)); const b = budget();
    if (b && spent) {
      const p = spent / b;
      if (p > frac + 0.1) out.push({ w: 9, ic: 'insight', t: 'Pengeluaran lebih cepat dari biasanya', s: 'Sudah ' + Math.round(p * 100) + ' persen dari anggaran, padahal bulan baru berjalan ' + Math.round(frac * 100) + ' persen.', act: 'go', v: 'finance' });
      else out.push({ w: 3, ic: 'insight', t: 'Pengeluaran bulan ini sesuai rencana', s: Math.round(p * 100) + ' persen dari anggaran terpakai, bulan berjalan ' + Math.round(frac * 100) + ' persen.', act: 'go', v: 'finance' });
    }
    const prevM = addMonths(m, -1); const cut = pad2(d0.getDate());
    const byCat = (arr) => { const o = {}; arr.forEach((x) => { o[x.cat || 'Lainnya'] = (o[x.cat || 'Lainnya'] || 0) + num(x.amount); }); return o; };
    const now = byCat(txMonth(m)), before = byCat(txMonth(prevM).filter((x) => String(x.date).slice(8, 10) <= cut));
    let best = null; Object.keys(now).forEach((k) => { const a = now[k], p = before[k] || 0; if (p > 0 && a - p > 100000 && a / p > 1.2 && (!best || a - p > best.d)) best = { k: k, d: a - p, r: a / p }; });
    if (best) out.push({ w: 7, ic: catIcon(best.k), t: best.k + ' naik ' + Math.round((best.r - 1) * 100) + ' persen', s: 'Dibanding tanggal yang sama bulan lalu, lebih ' + (S.hide ? 'Rp•••••' : rupiah(best.d)) + '.', act: 'go', v: 'finance' });
    const lim = catLimits(); Object.keys(lim).forEach((k) => { const l = num(lim[k]); const a = now[k] || 0; if (l && a >= l * 0.9) out.push({ w: 8, ic: catIcon(k), t: 'Batas ' + k + (a > l ? ' terlewati' : ' hampir habis'), s: (S.hide ? 'Rp•••••' : rupiah(a)) + ' dari batas ' + (S.hide ? 'Rp•••••' : rupiah(l)) + '.', act: 'go', v: 'finance' }); });
    const bills = list('bills').filter((x) => x.paidMonth !== ym(t) && daysBetween(t, billDue(x)) <= 7);
    if (bills.length) out.push({ w: 8, ic: 'jatuh-tempo', t: bills.length + ' tagihan jatuh tempo minggu ini', s: bills.map((x) => x.name).slice(0, 3).join(', ') + '.', act: 'go', v: 'finance' });
    list('trips').filter((x) => x.from && x.from > t && daysBetween(t, x.from) <= 14).forEach((tr) => { const p = packPct(tr); if (p < 60) out.push({ w: 7, ic: 'packing', t: tr.name + ' ' + relDay(daysBetween(t, tr.from)), s: 'Packing baru ' + p + ' persen siap.', act: 'go', v: 'trip/' + tr.id }); });
    list('maint').forEach((x) => { const n = daysBetween(t, maintNext(x)); if (n < 0) out.push({ w: 6, ic: maintIcon(x.cat), t: x.name + ' terlewat ' + (-n) + ' hari', s: 'Tandai selesai kalau sudah dikerjakan.', act: 'maint-open', id: x.id }); });
    noteAlerts().filter((x) => x.left <= 183).forEach((x) => out.push({ w: 6, ic: 'kebutuhan-diri', t: x.n.title + (x.left < 0 ? ' sudah habis masa berlakunya' : ' berlaku sampai ' + fmtShort(x.n.expiry)), s: 'Siapkan perpanjangannya lebih awal.', act: 'go', v: 'notes' }));
    upcomingDates(7).forEach((x) => out.push({ w: 5, ic: 'hiburan', t: dateLabel(x.d, x.on) + ' ' + relDay(daysBetween(t, x.on)), s: fmtLong(x.on) + '.', act: 'date-open', id: x.d.id }));
    const mon = mondayOf(t); const daysLeft = 7 - ((d0.getDay() + 6) % 7);
    adults().forEach((w) => { const mm = exWeek(w, mon), tg = exTarget(w); if (mm >= tg) out.push({ w: 4, ic: 'exercise', t: w + ' sudah mencapai target olahraga minggu ini', s: mm + ' menit olahraga. Hebat.', act: 'liv-go', v: 'Olahraga' }); else if (list('exercise').some((x) => x.who === w)) out.push({ w: 3, ic: 'exercise', t: w + ' tinggal ' + (tg - mm) + ' menit olahraga', s: 'Untuk target minggu ini, ' + daysLeft + ' hari lagi.', act: 'liv-go', v: 'Olahraga' }); });
    list('habits').forEach((hb) => (hb.who || []).forEach((w) => { const s = streak(hb, w); if (s >= 7) out.push({ w: 4, ic: 'habit', t: w + ' ' + s + ' hari berturut-turut', s: hb.name + '.', act: 'liv-go', v: 'Kebiasaan' }); }));
    list('goals').forEach((g) => { const sv = goalSaved(g), tg = num(g.target); if (tg && sv >= tg) out.push({ w: 5, ic: goalIcon(g.kind), t: g.name + ' sudah tercapai', s: 'Terkumpul ' + (S.hide ? 'Rp•••••' : rupiah(sv)) + '.', act: 'goal-open', id: g.id }); else { const pc = goalPace(g); if (pc) out.push({ w: 3, ic: goalIcon(g.kind), t: g.name, s: pc, act: 'goal-open', id: g.id }); } });
    const groc = list('grocery').filter((x) => !x.bought && !x.done).length; if (groc) out.push({ w: 2, ic: 'grocery', t: groc + ' barang di daftar belanja', s: 'Bagikan ke WhatsApp sebelum belanja.', act: 'liv-go', v: 'Belanja' });
    return out.sort((a, b2) => b2.w - a.w);
  }
  const insightRow = (x) => row(x.ic, x.t, x.s, '', x.act, (x.v ? ' data-v="' + esc(x.v) + '"' : '') + (x.id ? ' data-id="' + esc(x.id) + '"' : ''));

  // ---------- Annual life review
  function longestStreak(hb, w, from, to) { let best = 0, cur = 0; for (let d = from; d <= to; d = addDays(d, 1)) { if (habitDone(hb, d, w)) { cur++; best = Math.max(best, cur); } else cur = 0; } return best; }
  function reviewData(y) {
    const from = y + '-01-01', to = y + '-12-31'; const inY = (d) => d && String(d).slice(0, 10) >= from && String(d).slice(0, 10) <= to;
    const tx = list('tx').filter((x) => inY(x.date)); const byCat = {}; const byMon = {};
    tx.forEach((x) => { byCat[x.cat || 'Lainnya'] = (byCat[x.cat || 'Lainnya'] || 0) + num(x.amount); const mo = String(x.date).slice(0, 7); byMon[mo] = (byMon[mo] || 0) + num(x.amount); });
    const months = Object.keys(byMon).length;
    const topMon = Object.keys(byMon).sort((a, b) => byMon[b] - byMon[a])[0];
    const ex = {}; list('exercise').filter((x) => inY(x.date)).forEach((x) => { ex[x.who] = (ex[x.who] || 0) + num(x.minutes); });
    const mealDays = {}; list('meals').filter((x) => inY(x.date)).forEach((x) => { mealDays[x.who + x.date] = 1; });
    let bestHabit = null; const end = to < todayStr() ? to : todayStr();
    list('habits').forEach((hb) => (hb.who || []).forEach((w) => { const s = longestStreak(hb, w, from, end); if (s && (!bestHabit || s > bestHabit.s)) bestHabit = { s: s, w: w, n: hb.name }; }));
    const savedY = {}; list('saves').filter((x) => inY(x.date)).forEach((x) => { savedY[x.goal] = (savedY[x.goal] || 0) + num(x.amount); });
    return {
      total: sum(tx), count: tx.length, avg: months ? sum(tx) / months : 0, cats: Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).slice(0, 3).map((k) => [k, byCat[k]]), topMon: topMon ? [topMon, byMon[topMon]] : null,
      trips: list('trips').filter((x) => inY(x.from)).sort((a, b) => String(a.from).localeCompare(String(b.from))),
      memories: list('memories').filter((x) => inY(x.date)).sort((a, b) => String(a.date).localeCompare(String(b.date))),
      agenda: list('agenda').filter((x) => inY(x.date) && x.status !== 'Batal').length, maint: list('maint').filter((x) => inY(x.last)).length,
      ex: ex, mealDays: Object.keys(mealDays).length, bestHabit: bestHabit,
      goals: list('goals').map((g) => ({ g: g, y: savedY[g.id] || 0, all: goalSaved(g) })).filter((x) => x.y || x.all)
    };
  }
  function reviewText(y, r) {
    const L = ['*Annual life review ' + y + '*', (duo() ? 'Keluarga ' + famName() : famName())];
    if (r.trips.length) L.push('', '*Perjalanan*'), r.trips.forEach((x) => L.push('• ' + x.name + ', ' + tripWhen(x)));
    if (r.memories.length) L.push('', '*Memories*'), r.memories.slice(0, 12).forEach((x) => L.push('• ' + fmtShort(x.date) + ', ' + x.title));
    const exs = Object.keys(r.ex); if (exs.length) L.push('', '*Olahraga*'), exs.forEach((w) => L.push('• ' + w + ': ' + r.ex[w].toLocaleString('id-ID') + ' menit'));
    if (r.bestHabit) L.push('', '*Kebiasaan terbaik*', '• ' + r.bestHabit.w + ', ' + r.bestHabit.n + ', ' + r.bestHabit.s + ' hari berturut-turut');
    L.push('', r.agenda + ' agenda bersama tercatat tahun ini.');
    return L.join('\n') + '\n\nDari everyday.';
  }

  VIEWS.story = function () {
    const t = todayStr(); const y = t.slice(0, 4); const mo = Number(t.slice(5, 7));
    let h = head('Semua menu', 'Cerita kita', 'Tabungan, memories, jurnal, dan rangkuman tahunan');
    const revY = mo === 12 ? y : String(Number(y) - (mo === 1 ? 1 : 0));
    if (mo === 12 || mo === 1) h += '<a href="#review" style="text-decoration:none;color:#fff">' + hero('Annual life review', 'Tahun ' + revY + ' kita', 'Rangkuman pengeluaran, perjalanan, memories, olahraga, dan kebiasaan sepanjang ' + revY + '.', 'annual-review') + '</a>';
    else h += hero('Cerita kita', list('memories').length + ' memories', list('goals').length + ' family goals sedang dikejar bersama.', 'aspek-story');
    // smart assistant
    const ins = insights();
    let sa = h2('Smart assistant', 'smart-assistant', ins.length > 4 ? '<button data-act="insight-all">Lihat semua</button>' : '');
    ins.slice(0, 4).forEach((x) => { sa += insightRow(x); });
    if (!ins.length) sa += '<div class="empty">Saran akan muncul setelah ada catatan pengeluaran, agenda, atau kebiasaan.</div>';
    sa += '<div class="muted">Dihitung otomatis di HP ini dari data kita. Bukan pengganti saran ahli keuangan atau kesehatan.</div>';
    h += '<div class="card glass">' + sa + '</div>';
    // family goals
    const goals = list('goals').sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')));
    let fg = h2('Family goals', 'family-goals', '<button data-act="goal-new">Tambah</button>');
    goals.forEach((g) => { const sv = goalSaved(g), tg = num(g.target); fg += '<button data-act="goal-open" data-id="' + g.id + '" style="text-align:left;display:flex;gap:10px;align-items:center">' + tic(goalIcon(g.kind)) + '<span style="flex:1;min-width:0">' + bar(g.name + (g.owner && g.owner !== 'Keluarga' ? ', ' + g.owner : ''), tg ? money(sv) + ' dari ' + money(tg) : money(sv), tg ? sv / tg * 100 : 0, tg && sv >= tg ? '' : role(g.owner) === 'K' ? '' : 'pink') + '</span></button>'; });
    if (!goals.length) fg += '<div class="empty">Tulis target keluarga, misalnya tabungan anak, dana darurat, atau impian bersama.</div>';
    const names = goals.map((g) => String(g.name).toLowerCase());
    const sam = fam().kids.map((k) => ['Tabungan ' + k, 'Tabungan anak', k]).concat([['Dana darurat', 'Dana darurat', 'Keluarga'], ['Liburan keluarga', 'Tabungan keluarga', 'Keluarga']]).filter((x) => names.indexOf(x[0].toLowerCase()) < 0);
    if (sam.length) fg += '<div class="chips">' + sam.map((x, i) => '<button class="chip" data-act="goal-sample" data-v="' + i + '">' + esc(x[0]) + '</button>').join('') + '</div>';
    S.goalSamples = sam;
    fg += '<div class="muted">Tabungan dicatat terpisah dan tidak dihitung sebagai pengeluaran di Keuangan.</div>';
    h += '<div class="card glass">' + fg + '</div>';
    // memories
    const mem = list('memories').sort((a, b) => String(b.date).localeCompare(String(a.date)));
    let me = h2('Memories', 'kenangan', '<button data-act="memory-new">Tambah</button>');
    mem.slice(0, 4).forEach((x) => { me += memoryRow(x); });
    if (!mem.length) me += '<div class="empty">Simpan momen keluarga dengan foto dan ceritanya. Fotonya tersimpan di folder Drive bersama.</div>';
    if (mem.length > 4) me += '<div class="chips"><button class="chip" data-act="go" data-v="memories">Lihat semua ' + mem.length + ' memories</button></div>';
    h += '<div class="card glass">' + me + '</div>';
    // jurnal pribadi
    let jp = h2('Jurnal pribadi', 'jurnal-pribadi', S.jKey ? '<button data-act="journal-lock">Kunci</button>' : '');
    if (!S.jKey) jp += '<div class="empty">Hanya untuk ' + esc(S.cfg.user) + ', tersimpan di HP ini saja dan tidak dikirim ke Sheet bersama.</div><button class="btn" data-act="journal-open">Buka jurnal dengan PIN</button>';
    else {
      const js = (S.journal || []).slice().sort((a, b) => String(b.date + b.at).localeCompare(String(a.date + a.at)));
      js.slice(0, 20).forEach((x) => { jp += row('jurnal-pribadi', x.title || fmtLong(x.date), [fmtMid(x.date), x.mood, String(x.text || '').slice(0, 60)].filter(Boolean).join(' · '), '', 'journal-entry', ' data-id="' + esc(x.id) + '"'); });
      if (!js.length) jp += '<div class="empty">Belum ada tulisan. Ceritakan harimu.</div>';
      jp += '<button class="btn" data-act="journal-new">Tulis jurnal</button><div class="muted">Jurnal terkunci dengan PIN ' + esc(S.cfg.user) + '. Kalau lupa PIN atau everyday. dihapus dari HP, isi jurnal tidak bisa dikembalikan.</div>';
    }
    h += '<div class="card glass">' + jp + '</div>';
    h += '<div class="card glass">' + row('annual-review', 'Annual life review', 'Rangkuman tahun kita, bisa dibagikan dan dicetak', '', 'go', ' data-v="review"') + '</div>';
    return h;
  };
  function memoryRow(x) {
    const ph = (x.photos || []).filter(isPhotoId);
    return '<button class="row" data-act="memory-open" data-id="' + x.id + '" style="align-items:center">' + (ph.length ? photoImg(ph[0], 64) : tic('kenangan')) + '<span class="t"><b>' + esc(x.title) + '</b><small>' + esc([fmtLong(x.date), x.place, (x.who || []).join(', ')].filter(Boolean).join(' · ')) + '</small></span>' + (ph.length > 1 ? '<span class="amt">' + ph.length + ' foto</span>' : '') + '</button>';
  }
  VIEWS.memories = function () {
    const mem = list('memories').sort((a, b) => String(b.date).localeCompare(String(a.date)));
    let h = head('Cerita kita', 'Memories', mem.length + ' momen keluarga'); let yr = '';
    let card = '';
    mem.forEach((x) => { const y = String(x.date).slice(0, 4); if (y !== yr) { if (card) h += '<div class="card glass">' + card + '</div>'; card = h2('Tahun ' + y, 'kenangan'); yr = y; } card += memoryRow(x); });
    if (card) h += '<div class="card glass">' + card + '</div>';
    if (!mem.length) h += '<div class="card glass"><div class="empty">Belum ada memories.</div></div>';
    h += '<button class="btn" data-act="memory-new">Tambah memories</button>';
    return h;
  };
  VIEWS.review = function () {
    const t = todayStr(); const years = [];
    list('tx').concat(list('memories'), list('trips').map((x) => ({ date: x.from }))).forEach((x) => { const y = String(x.date || '').slice(0, 4); if (/^\d{4}$/.test(y) && years.indexOf(y) < 0) years.push(y); });
    if (years.indexOf(t.slice(0, 4)) < 0) years.push(t.slice(0, 4)); years.sort();
    const y = years.indexOf(S.revYear) >= 0 ? S.revYear : t.slice(0, 4); const r = reviewData(y);
    let h = head('Cerita kita', 'Annual life review ' + y, 'Rangkuman tahun ' + famName());
    if (years.length > 1) h += chips(years, y, 'rev-year');
    h += hero('Tahun ' + y + ' kita', r.memories.length + ' memories', r.trips.length + ' perjalanan dan ' + r.agenda + ' agenda bersama tercatat' + (y === t.slice(0, 4) && t.slice(5) < '12-31' ? ' sampai hari ini.' : '.'), 'annual-review');
    let f = h2('Keuangan', 'tunai') + '<div class="parsed"><span>Total pengeluaran</span><span>' + money(r.total) + '</span></div><div class="parsed"><span>Rata-rata per bulan</span><span>' + money(r.avg) + '</span></div>' + (r.topMon ? '<div class="parsed"><span>Bulan paling besar</span><span>' + esc(monthName(r.topMon[0])) + ', ' + money(r.topMon[1]) + '</span></div>' : '');
    r.cats.forEach((c) => { f += bar(c[0], money(c[1]), c[1] / (r.total || 1) * 100); });
    if (!r.count) f += '<div class="empty">Belum ada catatan pengeluaran di ' + y + '.</div>';
    h += '<div class="card glass">' + f + '</div>';
    let tr = h2('Perjalanan', 'travel', r.trips.length + ' perjalanan'); r.trips.forEach((x) => { tr += row('travel', x.name, [tripWhen(x), x.place].filter(Boolean).join(' · '), '', 'go', ' data-v="trip/' + x.id + '"'); });
    if (!r.trips.length) tr += '<div class="empty">Belum ada perjalanan tercatat.</div>';
    h += '<div class="card glass">' + tr + '</div>';
    let mm = h2('Memories', 'kenangan', r.memories.length + ' momen');
    const ph = []; r.memories.forEach((x) => (x.photos || []).forEach((p) => { if (isPhotoId(p) && ph.length < 9) ph.push(p); }));
    if (ph.length) mm += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + ph.map((p) => photoImg(p, 96).replace('width:96px;height:96px', 'width:100%;aspect-ratio:1;height:auto')).join('') + '</div>';
    r.memories.slice(0, 12).forEach((x) => { mm += row('kenangan', x.title, fmtLong(x.date), '', 'memory-open', ' data-id="' + x.id + '"'); });
    if (!r.memories.length) mm += '<div class="empty">Belum ada memories di ' + y + '.</div>';
    h += '<div class="card glass">' + mm + '</div>';
    let lw = h2('Makan dan sehat', 'aspek-living-well');
    Object.keys(r.ex).forEach((w) => { lw += '<div class="parsed"><span>Olahraga ' + esc(w) + '</span><span>' + r.ex[w].toLocaleString('id-ID') + ' menit</span></div>'; });
    lw += '<div class="parsed"><span>Hari jurnal makan terisi</span><span>' + r.mealDays + '</span></div>';
    if (r.bestHabit) lw += '<div class="parsed"><span>Kebiasaan terbaik</span><span>' + esc(r.bestHabit.w + ', ' + r.bestHabit.n + ', ' + r.bestHabit.s + ' hari') + '</span></div>';
    h += '<div class="card glass">' + lw + '</div>';
    let gl = h2('Family goals', 'family-goals'); r.goals.forEach((x) => { gl += '<div class="parsed"><span>' + esc(x.g.name) + '</span><span>' + money(x.y) + ' di ' + y + '</span></div>'; });
    if (!r.goals.length) gl += '<div class="empty">Belum ada tabungan tercatat.</div>';
    gl += '<div class="parsed"><span>Agenda bersama</span><span>' + r.agenda + '</span></div><div class="parsed"><span>Perawatan rumah selesai</span><span>' + r.maint + '</span></div>';
    h += '<div class="card glass">' + gl + '</div>';
    h += '<div class="btns no-print">' + shareBtn('share-review', 'Bagikan ke WhatsApp', ' data-v="' + y + '"') + '<button class="btn ghost" data-act="print">Cetak atau simpan PDF</button></div>';
    return h;
  };

  // ---------- Form Story
  function goalForm(g, sample) {
    const isNew = !g;
    g = g || { id: uid('F'), name: sample ? sample[0] : '', kind: sample ? sample[1] : 'Tabungan keluarga', owner: sample ? sample[2] : 'Keluarga', target: '', due: '', note: '' };
    const saves = isNew ? [] : list('saves').filter((s) => s.goal === g.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const sv = isNew ? 0 : goalSaved(g);
    const body = (!isNew ? '<div class="card glass" style="text-align:center"><div class="muted">Terkumpul</div><b style="font-size:26px">' + money(sv) + '</b>' + (num(g.target) ? '<div class="muted">dari ' + money(g.target) + (goalPace(g) ? '. ' + esc(goalPace(g)) : '') + '</div>' : '') + '<div class="btns"><button class="btn" data-act="save-new" data-v="in">Tambah tabungan</button><button class="btn ghost" data-act="save-new" data-v="out">Ambil</button></div></div>' : '') +
      field('Nama target', inp('name', g.name, 'text', 'Contoh: Tabungan sekolah si kakak')) + field('Jenis', pickHtml('kind', GOAL_KINDS.map((k) => k[0]), g.kind)) +
      field('Untuk', pickHtml('owner', ['Keluarga'].concat(people()), g.owner)) +
      '<div class="f2">' + field('Target', inp('target', g.target ? num(g.target).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) + field('Tercapai sebelum', inp('due', g.due, 'date')) + '</div>' +
      field('Catatan', inp('note', g.note, 'text', 'Contoh: di rekening tabungan anak')) +
      '<button class="btn' + (isNew ? '' : ' ghost') + '" data-act="goal-save">Simpan target</button>' +
      (saves.length ? '<div class="card glass">' + h2('Riwayat tabungan', 'laporan') + saves.slice(0, 30).map((s) => row(num(s.amount) < 0 ? 'tunai' : 'tabungan-anak', (num(s.amount) < 0 ? 'Diambil ' : 'Ditabung ') + (S.hide ? 'Rp•••••' : rupiah(Math.abs(num(s.amount)))), [fmtMid(s.date), s.who, s.note].filter(Boolean).join(' · '), '', 'save-open', ' data-id="' + s.id + '"')).join('') + '</div>' : '') +
      (!isNew ? '<button class="btn danger" data-act="goal-del">Hapus target</button>' : '');
    openSheet(isNew ? 'Family goal baru' : g.name, body, (r) => { r.dataset.id = g.id; moneyInput(r, 'target'); });
    S.formGoal = g;
  }
  function saveForm(s, dir) {
    const g = S.formGoal; const isNew = !s; s = s || { id: uid('V'), goal: g.id, date: todayStr(), amount: '', who: S.cfg.user, note: '' };
    const out = isNew ? dir === 'out' : num(s.amount) < 0;
    const body = '<div class="card glass" style="text-align:center"><div class="f"><label>' + (out ? 'Berapa yang diambil?' : 'Berapa yang ditabung?') + '</label><input class="amount" name="amount" inputmode="numeric" placeholder="Rp0" value="' + (s.amount ? Math.abs(num(s.amount)).toLocaleString('id-ID') : '') + '"></div></div>' +
      field('Oleh', pickHtml('who', WHO(), s.who)) + '<div class="f2">' + field('Tanggal', inp('date', s.date, 'date')) + field('Catatan', inp('note', s.note, 'text', 'Opsional')) + '</div>' +
      '<button class="btn" data-act="save-save" data-v="' + (out ? 'out' : 'in') + '">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="save-del">Hapus</button>' : '');
    openSheet((out ? 'Ambil dari ' : 'Tabung ke ') + g.name, body, (r) => { moneyInput(r, 'amount'); });
    S.formSave = s;
  }
  function memoryForm(x) {
    const isNew = !x; x = x || { id: uid('Y'), date: todayStr(), title: '', story: '', who: people(), place: '', photos: [] };
    S.formMemory = Object.assign({}, x, { photos: (x.photos || []).slice() });
    const body = field('Judul momen', inp('title', x.title, 'text', 'Contoh: Pertama kali berenang')) +
      '<div class="f2">' + field('Tanggal', inp('date', x.date, 'date')) + field('Tempat', inp('place', x.place, 'text', 'Opsional')) + '</div>' +
      field('Siapa saja', pickHtml('who', people(), x.who || [], true)) +
      field('Cerita', area('story', x.story, 'Tulis ceritanya supaya kita ingat lagi nanti')) +
      '<div class="f"><label>Foto, paling banyak 6</label><div id="mem-photos" style="display:flex;gap:8px;flex-wrap:wrap"></div><label class="btn ghost" style="cursor:pointer">Pilih foto<input type="file" accept="image/*" multiple name="photo" hidden></label><div id="mem-state" class="muted">' + (S.cfg.mode === 'sheet' ? 'Foto diperkecil lalu disimpan di folder Drive bersama, supaya terlihat di HP berdua.' : 'Mode HP saja: foto hanya tersimpan di HP ini.') + '</div></div>' +
      '<button class="btn" data-act="memory-save">Simpan</button>' + (!isNew ? '<div class="btns">' + shareBtn('memory-share', 'Bagikan ke WhatsApp') + '<button class="btn danger" data-act="memory-del">Hapus</button></div>' : '');
    openSheet(isNew ? 'Memories baru' : x.title, body, (r) => {
      paintMemPhotos(r);
      const ph = $('[name="photo"]', r);
      ph.addEventListener('change', async () => {
        const files = Array.from(ph.files || []).slice(0, 6 - S.formMemory.photos.length); const st = $('#mem-state', r);
        if (!files.length) { toast('Sudah 6 foto.'); return; }
        S.uploading = true;
        for (let i = 0; i < files.length; i++) {
          st.innerHTML = '<span class="spin"></span> Menyimpan foto ' + (i + 1) + ' dari ' + files.length;
          try { const id = await uploadPhoto(files[i]); S.formMemory.photos.push(id); paintMemPhotos(r); }
          catch (e) { st.textContent = e.code === 'NETWORK' ? 'Tidak ada internet. Foto belum tersimpan.' : e.code === 'UNKNOWN_ACTION' ? 'Perbarui Code.gs ke versi 1.6.0 dulu supaya foto bisa disimpan.' : 'Foto belum bisa disimpan. Coba lagi.'; S.uploading = false; ph.value = ''; return; }
        }
        S.uploading = false; ph.value = ''; st.textContent = 'Foto tersimpan. Ketuk Simpan.';
      });
    });
  }
  function paintMemPhotos(r) {
    const box = $('#mem-photos', r); if (!box) return;
    box.innerHTML = S.formMemory.photos.map((id, i) => '<span style="position:relative">' + photoImg(id, 84) + '<button type="button" class="circle glass" data-act="mem-photo-del" data-v="' + i + '" aria-label="Hapus foto" style="position:absolute;top:-6px;right:-6px;width:26px;height:26px;font-size:12px">✕</button></span>').join('');
    hydratePhotos();
  }
  function memoryView(x) {
    const ph = (x.photos || []).filter(isPhotoId);
    const body = '<div class="muted">' + esc([fmtLong(x.date), x.place, (x.who || []).join(', ')].filter(Boolean).join(' · ')) + '</div>' +
      (ph.length ? '<div style="display:grid;grid-template-columns:repeat(' + (ph.length === 1 ? 1 : 2) + ',1fr);gap:8px">' + ph.map((p) => photoImg(p, 160).replace('width:160px;height:160px', 'width:100%;height:auto;max-height:420px;object-fit:contain')).join('') + '</div>' : '') +
      (x.story ? '<div class="card glass" style="white-space:pre-wrap;font-size:15px;line-height:1.5">' + esc(x.story) + '</div>' : '') +
      '<div class="btns"><button class="btn ghost" data-act="memory-edit" data-id="' + x.id + '">Ubah</button>' + shareBtn('memory-share', 'Bagikan cerita', ' data-id="' + x.id + '"') + '</div>';
    openSheet(x.title, body, () => hydratePhotos());
    S.formMemory = x;
  }
  function journalForm(x) {
    const isNew = !x; x = x || { id: 'J' + Date.now().toString(36), date: todayStr(), title: '', mood: '', text: '', at: nowIso() };
    const body = '<div class="f2">' + field('Tanggal', inp('date', x.date, 'date')) + field('Judul', inp('title', x.title, 'text', 'Opsional')) + '</div>' +
      field('Perasaan hari ini', pickHtml('mood', MOODS, x.mood)) + field('Tulisan', area('text', x.text, 'Tulis apa saja. Hanya kamu yang bisa membaca ini.').replace('<textarea', '<textarea style="min-height:220px"')) +
      '<button class="btn" data-act="journal-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="journal-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tulis jurnal' : (x.title || fmtLong(x.date)), body);
    S.formJournal = x;
  }

  /* ============ BERANDA BARU, SEMUA MENU, TAGIHAN ============ */
  const PAY_VIA = ['Mobile banking', 'Internet banking', 'Dompet digital', 'Transfer bank', 'Autodebet', 'Tunai', 'Lainnya'];
  function quickMenu(t) {
    const u = S.cfg.user; const m = ym(t);
    const unpaid = list('bills').filter((b) => b.paidMonth !== m).length;
    const nm = list('maint').map((x) => maintNext(x)).sort()[0];
    const ag = agendaOn(t).length;
    const items = [
      ['tunai', 'Keuangan', 'go', 'finance', money(sum(txMonth(m))) + ' bulan ini'],
      ['meal-journal', 'Makan', 'liv-go', 'Jurnal makan', kcalOf(u, t).toLocaleString('id-ID') + ' kalori'],
      ['exercise', 'Olahraga', 'liv-go', 'Olahraga', exWeek(u, mondayOf(t)) + ' menit minggu ini'],
      ['kalender-bersama', 'Kalender', 'go', 'calendar', ag ? ag + ' agenda hari ini' : 'Agenda dan tanggal penting'],
      ['home-maintenance', 'Perawatan rumah', 'go', 'perawatan', nm ? 'Berikutnya ' + relDay(daysBetween(t, nm)) : 'AC, filter air, mobil'],
      ['rekening', 'Notes penting', 'go', 'notes', list('notes').length + ' catatan'],
      ['jatuh-tempo', 'Tagihan', 'go', 'tagihan', unpaid ? unpaid + ' belum lunas' : list('bills').length ? 'Semua lunas' : 'Jatuh tempo dan lunas'],
      ['pengaturan', 'Semua menu', 'go', 'menu', 'Lihat semuanya']
    ];
    return '<div class="muted" style="font-weight:700;margin:2px 4px -6px">Menu cepat</div><div class="grid4">' + items.map((x) => qtile(x[0], x[1], x[2], x[3], x[4])).join('') + '</div>';
  }
  const qtile = (ic, label, act, v, subHtml) => '<button class="qt glass" data-act="' + act + '" data-v="' + esc(v) + '">' + icon(ic, 40) + '<b>' + esc(label) + '</b>' + (subHtml ? '<small>' + subHtml + '</small>' : '') + '</button>';
  const MENU = () => [
    ['Uang', [['tunai', 'Keuangan', 'go', 'finance', 'Pengeluaran bulan ini'], ['jatuh-tempo', 'Tagihan', 'go', 'tagihan', 'Jatuh tempo dan lunas'], ['laporan', 'Rekon bulanan', 'go', 'rekon', 'Cek double dan saran hemat'], ['tabungan-anak', 'Tabungan', 'go', 'story', 'Target keluarga']]],
    ['Jadwal', [['kalender-bersama', 'Kalender', 'go', 'calendar', berdua('Agenda berdua', 'Agenda')], ['todo', 'To-do', 'go', 'todo', 'Tugas rumah'], ['agenda-keluarga', 'Tanggal penting', 'dates-all', '', 'Ulang tahun dan peringatan']]],
    ['Liburan dan rumah', [['travel', 'Liburan', 'go', 'planning', 'Itinerary, packing, anggaran'], ['home-maintenance', 'Perawatan rumah', 'go', 'perawatan', 'AC, filter air, mobil'], ['rekening', 'Notes penting', 'go', 'notes', 'Paspor, nomor listrik']]],
    ['Makan dan sehat', [['meal-journal', 'Jurnal makan', 'liv-go', 'Jurnal makan', 'Kalori hari ini'], ['meal-planner', 'Menu minggu ini', 'liv-go', 'Meal planner', 'Rencana masak'], ['grocery', 'Belanja', 'liv-go', 'Belanja', 'Daftar belanja'], ['exercise', 'Olahraga', 'liv-go', 'Olahraga', 'Menit per minggu'], ['habit', 'Kebiasaan', 'liv-go', 'Kebiasaan', 'Centang harian']]],
    ['Cerita kita', [['kenangan', 'Memories', 'go', 'memories', 'Foto dan cerita'], ['jurnal-pribadi', 'Jurnal pribadi', 'go', 'story', 'Terkunci dengan PIN'], ['smart-assistant', 'Saran', 'insight-all', '', 'Dari data kita'], ['annual-review', 'Rangkuman tahunan', 'go', 'review', 'Setiap 31 Desember']]],
    ['Lainnya', [['profil', 'Pengaturan', 'settings', '', 'PIN, kode rumah, data'], ['privasi', 'Keamanan dan data', 'faq', '', 'Tanya jawab']]]
  ];
  VIEWS.menu = function () {
    let h = head('everyday.', 'Semua menu', 'Semua isi everyday., dikelompokkan sesuai kebutuhan sehari-hari');
    MENU().forEach((g) => { h += '<div class="muted" style="font-weight:700;margin:2px 4px -6px">' + esc(g[0]) + '</div><div class="grid3">' + g[1].map((x) => qtile(x[0], x[1], x[2], x[3], esc(x[4]))).join('') + '</div>'; });
    return h;
  };
  VIEWS.todo = function () { return head('Semua menu', 'To-do', berdua('Tugas rumah berdua', 'Tugas rumah')) + todoCard(); };
  VIEWS.perawatan = function () { return head('Semua menu', 'Perawatan rumah', 'Servis rutin supaya diingatkan tepat waktu') + maintCard(todayStr()); };
  function billText(b) {
    const paid = b.paidMonth === ym(todayStr());
    return '*Tagihan ' + b.name + '*\n' + rupiah(b.amount) + ', jatuh tempo ' + fmtLong(billDue(b)) +
      (b.payVia || b.payTo ? '\nBayar lewat ' + [b.payVia, b.payTo ? 'ke ' + b.payTo : ''].filter(Boolean).join(' ') : '') +
      (b.payNumber ? '\nNomor ' + b.payNumber : '') + (b.note ? '\n' + b.note : '') +
      '\n' + (paid ? 'Sudah dibayar' + (b.paidBy ? ' oleh ' + b.paidBy : '') : 'Belum dibayar') + '\n\nDari everyday.';
  }
  VIEWS.tagihan = function () {
    const t = todayStr(); const m = ym(t);
    const bills = list('bills').map((b) => ({ b: b, d: billDue(b), paid: b.paidMonth === m })).sort((a, b2) => (a.paid ? 1 : 0) - (b2.paid ? 1 : 0) || a.d.localeCompare(b2.d));
    const total = bills.reduce((a, x) => a + num(x.b.amount), 0); const paidN = bills.filter((x) => x.paid).length; const left = bills.filter((x) => !x.paid).reduce((a, x) => a + num(x.b.amount), 0);
    const next = bills.find((x) => !x.paid);
    let h = head('Keuangan', 'Tagihan', 'Tagihan rutin setiap bulan, lengkap dengan cara bayarnya');
    h += hero('Tagihan ' + esc(monthName(m)), money(total), bills.length ? paidN + ' dari ' + bills.length + ' tagihan sudah lunas. Sisa ' + (S.hide ? 'Rp•••••' : rupiah(left)) + '.' : 'Belum ada tagihan rutin.', 'jatuh-tempo',
      next ? '<div class="pills"><span>' + esc(next.b.name + ', ' + relDay(daysBetween(t, next.d))) + '</span></div>' : '');
    let c = h2('Bulan ini', 'jatuh-tempo', bills.length ? 'Ketuk lingkaran kalau sudah dibayar' : '');
    bills.forEach((x) => {
      const n = daysBetween(t, x.d);
      const meta = x.paid ? 'Lunas' + (x.b.paidAt ? ' ' + fmtMid(x.b.paidAt) : '') + (x.b.paidBy ? ' oleh ' + x.b.paidBy : '') : 'Jatuh tempo ' + fmtMid(x.d) + ', ' + relDay(n) + (x.b.payVia ? ' · ' + x.b.payVia : '');
      c += '<div class="row"><button class="check' + (x.paid ? ' done' : '') + '" data-act="bill-check" data-id="' + x.b.id + '" aria-label="' + (x.paid ? 'Batalkan lunas' : 'Tandai lunas') + '">' + (x.paid ? CHECK : '') + '</button>' + tic(catIcon(x.b.cat)) +
        '<button class="t" data-act="bill-open" data-id="' + x.b.id + '" style="text-align:left"><b class="' + (x.paid ? 'strike' : '') + '">' + esc(x.b.name) + '</b><small>' + esc(meta) + '</small></button>' +
        '<span class="amt" style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">' + money(x.b.amount) + (x.paid ? '<span class="tag indigo">Lunas</span>' : '<span class="tag">Belum</span>') + '</span></div>';
    });
    if (!bills.length) c += '<div class="empty">Tambahkan internet, listrik, air, uang sekolah, dan tagihan lain yang datang setiap bulan.</div>';
    c += '<div class="chips"><button class="chip" data-act="bill-new">Tambah tagihan</button>' + (bills.some((x) => !x.paid) ? shareBtn('share-bills', 'Bagikan yang belum lunas', '', true) : '') + '</div>';
    c += '<div class="muted">Saat dicentang lunas, pengeluarannya otomatis tercatat di Keuangan. Bulan depan centangnya kosong lagi. Pengingat muncul di Beranda 3 hari sebelumnya, juga lewat email dan Google Calendar kalau sudah dipasang.</div>';
    return h + '<div class="card glass">' + c + '</div>';
  };
  function unpayBill(b) {
    const m = ym(todayStr());
    confirmBox('Batalkan lunas ' + b.name + '?', 'Catatan pengeluaran tagihan ini untuk bulan ini ikut dihapus dari Keuangan.', 'Batalkan lunas', () => {
      list('tx').filter((x) => x.bill === b.id && ym(x.date) === m).forEach((x) => removeRow('tx', x.id));
      save('bills', Object.assign({}, b, { paidMonth: '', paidAt: '', paidBy: '' })); closeSheet(); toast(b.name + ' kembali belum lunas.');
    });
  }
  /* ============ 8. PANEL BAWAH (FORM) ============ */
  function fitSheet() {
    const sh = $('#sheet'); const vv = window.visualViewport; if (!sh || !vv || $('#sheet-wrap').hidden) { if (sh) { sh.style.maxHeight = ''; sh.style.bottom = ''; } return; }
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    if (kb > 60) { sh.style.bottom = kb + 'px'; sh.style.maxHeight = Math.round(vv.height - 8) + 'px'; } else { sh.style.bottom = ''; sh.style.maxHeight = ''; }
  }
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', fitSheet); window.visualViewport.addEventListener('scroll', fitSheet); }
  function openSheet(title, body, onReady) {
    $('#sheet').innerHTML = '<div class="grab"></div><div class="sheet-head"><h3>' + esc(title) + '</h3><button class="circle glass" data-act="close" aria-label="Tutup">✕</button></div>' + body;
    $('#sheet-wrap').hidden = false; $('#sheet').scrollTop = 0; document.body.classList.add('sheet-open');
    if (onReady) onReady($('#sheet'));
    dateHints($('#sheet'));
  }
  // Angka panjang (misalnya Rp2.500.000) mengecil sendiri supaya tetap muat di kotaknya, berapa pun ukuran huruf di HP.
  function fitNumbers(root) {
    $$('.stat b', root).forEach((el) => {
      el.style.fontSize = ''; let fs = parseFloat(getComputedStyle(el).fontSize) || 18; let i = 0;
      while (el.scrollWidth > el.clientWidth + 1 && fs > 11 && i++ < 12) { fs -= 1; el.style.fontSize = fs + 'px'; }
    });
  }
  window.addEventListener('resize', () => fitNumbers(document));
  function dateHints(root) {
    $$('input[type="date"]', root).forEach((el) => {
      if (el.dataset.hint) return; el.dataset.hint = '1';
      const h = document.createElement('div'); h.className = 'muted date-hint'; el.insertAdjacentElement('afterend', h);
      const paint = () => { h.textContent = /^\d{4}-\d{2}-\d{2}$/.test(el.value) ? fmtLong(el.value) : ''; };
      el.addEventListener('input', paint); el.addEventListener('change', paint); paint();
    });
  }
  function closeSheet() { if (recog) micStop(null); $('#sheet-wrap').hidden = true; $('#sheet').innerHTML = ''; document.body.classList.remove('sheet-open'); if (window.scrollX) window.scrollTo(0, window.scrollY); }
  function confirmBox(title, text, yes, onYes, danger) {
    $('#dialog').innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="btns"><button class="btn ghost" data-act="dlg-no">Batal</button><button class="btn' + (danger ? ' danger' : '') + '" data-act="dlg-yes">' + esc(yes) + '</button></div>';
    $('#dialog-wrap').hidden = false; S.dlgYes = onYes;
  }
  const field = (label, inner) => '<div class="f"><label>' + esc(label) + '</label>' + inner + '</div>';
  const inp = (name, val, type, ph, extra) => '<input class="in" name="' + name + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (extra || '') + '>';
  const sel = (name, opts, val) => '<select class="in" name="' + name + '">' + opts.map((o) => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>';
  const area = (name, val, ph) => '<textarea class="in" name="' + name + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(val || '') + '</textarea>';
  function pickHtml(name, opts, val, multi) {
    const vals = multi ? (val || []) : [val];
    return '<div class="pick" data-pick="' + name + '"' + (multi ? ' data-multi="1"' : '') + '>' + opts.map((o) => '<button type="button" class="' + (['A', 'B'].indexOf(role(o)) >= 0 ? role(o) : '') + (vals.indexOf(o) >= 0 ? ' on' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>';
  }
  function whoFold(opts, val, open) {
    return '<details class="whofold"' + (open ? ' open' : '') + '><summary>Untuk ' + esc((val || []).join(' dan ') || S.cfg.user) + '. Ketuk untuk menambah atau mengganti orang</summary><div style="margin-top:10px">' + pickHtml('who', opts, val, true) + '</div></details>';
  }
  function pickVal(root, name) {
    const p = $('[data-pick="' + name + '"]', root); const on = $$('button.on', p).map((b) => b.dataset.v);
    return p.dataset.multi ? on : (on[0] || '');
  }
  const formVal = (root, name) => { const el = $('[name="' + name + '"]', root); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  function moneyInput(root, name) {
    const el = $('[name="' + name + '"]', root); if (!el) return;
    el.addEventListener('input', () => { const n = num(el.value); el.value = n ? n.toLocaleString('id-ID') : ''; });
  }

  // ---------- Catat pengeluaran
  function txForm(x, prefill) {
    const isNew = !x; x = x || Object.assign({ id: uid('T'), date: todayStr(), who: S.cfg.user, wallet: DW(), cat: 'Dapur', amount: '', note: '', special: '', source: 'Ketik manual' }, prefill || {});
    const specials = list('specials');
    const body = segTx('manual') +
      '<div class="card glass" style="text-align:center"><div class="f"><label>Berapa yang keluar?</label><input class="amount" name="amount" inputmode="numeric" placeholder="Rp0" value="' + (x.amount ? num(x.amount).toLocaleString('id-ID') : '') + '"></div></div>' +
      '<div class="f"><label>Kategori</label><div class="cats" data-pick="cat">' + CATS.map((c) => '<button type="button" class="cat' + (c[0] === x.cat ? ' on' : '') + '" data-v="' + c[0] + '">' + icon(c[1], 36, { tile: false }) + c[0] + '</button>').join('') + '</div></div>' +
      field('Dibayar oleh', pickHtml('who', WHO(), x.who)) +
      field('Keterangan', inp('note', x.note, 'text', 'Contoh: sayur, ayam, buah')) +
      '<div class="f2">' + field('Tanggal', inp('date', x.date, 'date')) + field('Dompet', sel('wallet', WALLETS(), x.wallet)) + '</div>' +
      (specials.length ? field('Acara khusus', sel('special', [['', 'Bukan acara khusus']].concat(specials.map((s) => [s.id, s.name])), x.special)) : '') +
      '<button class="btn" data-act="tx-save">Simpan</button>' + (!isNew ? '<div class="btns"><button class="btn ghost" data-act="tx-share">Bagikan ke WhatsApp</button><button class="btn danger" data-act="tx-del">Hapus</button></div>' : '');
    openSheet(isNew ? 'Catat pengeluaran' : 'Ubah catatan', body, (r) => { r.dataset.id = x.id; r.dataset.source = x.source || ''; moneyInput(r, 'amount'); if (isNew && !prefill) setTimeout(() => { const el = $('[name="amount"]', r); if (el) el.focus(); }, 200); });
    S.formTx = x;
  }
  function txFromForm(r) {
    const x = Object.assign({}, S.formTx);
    x.amount = num(formVal(r, 'amount')); x.cat = pickVal(r, 'cat') || 'Lainnya'; x.who = pickVal(r, 'who') || S.cfg.user;
    x.note = formVal(r, 'note'); x.date = formVal(r, 'date') || todayStr(); x.wallet = formVal(r, 'wallet'); x.special = formVal(r, 'special') || '';
    return x;
  }
  function txText(x) { return 'Pengeluaran ' + rupiah(x.amount) + ' untuk ' + (x.note || x.cat) + ' (' + x.cat + '), dibayar ' + (x.who === 'Berdua' ? 'berdua' : x.who) + ', ' + fmtLong(x.date) + '.\n\nDicatat di everyday.'; }

  // ---------- Paste teks dan foto invoice
  function segTx(on) {
    return '<div class="seg glass">' + [['voice', 'Bicara'], ['text', 'Paste teks'], ['photo', 'Foto invoice'], ['manual', 'Ketik manual']].map((x) => '<button type="button" class="' + (x[0] === on ? 'on' : '') + '" data-act="paste" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  }
  function pasteForm(mode) {
    if (mode === 'voice') { voiceForm(); return; }
    const body = segTx(mode) +
      (mode === 'text'
        ? '<div class="f"><label>Teks yang di-paste</label>' + area('raw', '', 'Salin notifikasi bank, dompet digital, atau pesan WhatsApp, lalu paste di sini') + '</div><button class="chip" data-act="clip" style="align-self:flex-start">Paste dari clipboard</button>'
        : '<div class="f"><label>Foto invoice atau struk</label><div class="btns"><label class="btn ghost" style="cursor:pointer;flex:1">Pilih dari galeri<input type="file" accept="image/*" name="photo" hidden></label><label class="btn ghost" style="cursor:pointer;flex:1">Ambil foto<input type="file" accept="image/*" capture="environment" name="photo" hidden></label></div><div class="muted">Bisa foto struk, atau screenshot bukti bayar dari galeri.</div><div id="ocr-state" class="muted"></div><img id="ocr-img" alt="" style="display:none;max-width:100%;border-radius:16px"></div>' + '<textarea class="in" name="raw" hidden></textarea>') +
      '<div id="parsed"></div>' +
      '<div class="muted" style="text-align:center">everyday. tidak terhubung ke akun bank atau dompet digital. Semua lewat paste teks atau foto invoice.</div>';
    openSheet(mode === 'text' ? 'Paste teks' : 'Foto invoice', body, (r) => {
      const ta = $('[name="raw"]', r);
      if (mode === 'text') { ta.addEventListener('input', () => showParsed(r, ta.value, 'Paste teks')); setTimeout(() => { if (ta.isConnected) ta.focus(); }, 200); }
      $$('[name="photo"]', r).forEach((ph) => ph.addEventListener('change', () => { if (ph.files[0]) readPhoto(r, ph.files[0]); ph.value = ''; }));
    });
  }
  function showOrders(r, o, source) {
    const box = $('#parsed', r); const since = addDays(todayStr(), -90);
    const old = list('tx').filter((t) => t.date >= since);
    o.list.forEach((x) => { x.dup = old.some((t) => num(t.amount) === x.total && (t.merchant === o.market || (x.shop && String(t.note || '').indexOf(x.shop) >= 0))); });
    S.orders = Object.assign({}, o, { source: source });
    const n = o.list.length;
    box.innerHTML = '<div class="card glass">' + h2('Terbaca ' + n + ' pesanan ' + o.market, '', 'centang yang mau disimpan') +
      o.list.map((x, i) => '<div class="ord"><label class="ord-top"><input type="checkbox" name="ord-' + i + '"' + (x.unpaid || x.dup ? '' : ' checked') + '><span class="t"><b>Pesanan ' + (i + 1) + (x.count > 1 ? ', ' + x.count + ' produk' : '') + '</b>' +
        (x.unpaid ? '<small class="ord-warn">Belum dibayar</small>' : x.dup ? '<small class="ord-warn">Sepertinya sudah pernah dicatat</small>' : '<small>Periksa dan rapikan tulisannya kalau perlu</small>') + '</span></label>' +
        field('Toko', inp('oshop-' + i, x.shop, 'text', 'Nama toko')) + field('Barang', inp('oitem-' + i, x.item, 'text', 'Contoh: lip cream')) +
        '<div class="f2">' + field('Jumlah', inp('oamt-' + i, x.total ? x.total.toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) + field('Kategori', sel('ocat-' + i, CATS.map((c) => c[0]), x.cat)) + '</div></div>').join('') +
      '<div class="f2">' + field('Tanggal', inp('odate', todayStr(), 'date')) + field('Dompet', sel('owallet', WALLETS(), wal(o.wallet))) + '</div>' +
      '<div class="muted">Layar Pesanan Saya tidak menampilkan tanggal beli, jadi tanggalnya diisi hari ini. Ganti kalau perlu. Pesanan yang belum dibayar atau sepertinya sudah tercatat tidak dicentang.</div></div>' +
      '<button class="btn" data-act="orders-save">Simpan pesanan yang dicentang</button>';
    dateHints(box); o.list.forEach((x, i) => moneyInput(box, 'oamt-' + i));
  }
  function showParsed(r, text, source) {
    const o = EDParse.orders ? EDParse.orders(text, learned()) : { list: [] };
    if (o.list.length) { S.parsed = null; showOrders(r, o, source); return; }
    S.orders = null;
    const p = EDParse.money(text, learned());
    const box = $('#parsed', r);
    if (!p.amount) { box.innerHTML = text.trim() ? '<div class="notice">Jumlah uang belum terbaca. Cek teksnya, atau ketik manual.</div>' : ''; return; }
    p.wallet = wal(p.wallet); S.parsed = Object.assign(p, { source: source });
    box.innerHTML = '<div class="card glass">' + h2('Terbaca otomatis', '', 'cek dulu sebelum disimpan') +
      [['Jumlah', rupiah(p.amount)], ['Toko atau penerima', p.merchant || '-'], ['Tanggal', fmtLong(p.date) + (p.time ? ', ' + p.time : '')], ['Kategori', p.cat], ['Dompet', p.wallet], ['Dibayar oleh', S.cfg.user]].map((x) => '<div class="parsed"><span>' + x[0] + '</span><span>' + esc(x[1]) + '</span></div>').join('') +
      '<div class="muted">Kategori ditebak dari nama toko. Kalau salah, ketuk Ubah dulu lalu ganti kategori, nanti everyday. ingat pilihanmu.</div></div>' +
      '<div class="btns"><button class="btn" data-act="parsed-save">Simpan catatan</button><button class="btn ghost" data-act="parsed-edit">Ubah dulu</button></div>';
  }
  function learned() { const r = setting('merchants', null); return r && r.map && typeof r.map === 'object' ? r.map : {}; }
  function learn(merchant, cat) {
    if (!merchant) return; const key = merchant.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40); const map = learned();
    if (map[key] === cat) return; map[key] = cat; save('settings', Object.assign({}, setting('merchants', { id: 'merchants' }), { id: 'merchants', map: map }));
  }
  let tessP;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!tessP) tessP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => { tessP = null; no(new Error('load')); }; document.head.appendChild(s); });
    return tessP;
  }
  async function readPhoto(r, file) {
    const st = $('#ocr-state', r); const img = $('#ocr-img', r);
    img.src = URL.createObjectURL(file); img.style.display = 'block';
    st.innerHTML = '<span class="spin"></span> Membaca foto. Pertama kali bisa sampai 30 detik.';
    try {
      await loadTesseract();
      const res = await window.Tesseract.recognize(file, 'ind+eng');
      const text = res && res.data ? res.data.text : '';
      st.textContent = text.trim() ? 'Foto terbaca. Cek hasilnya di bawah.' : 'Tulisan di foto belum terbaca. Coba foto lebih dekat dan terang.';
      showParsed(r, text, 'Foto invoice');
    } catch (e) { st.textContent = 'Foto belum bisa dibaca. Pastikan ada internet, lalu coba lagi, atau ketik manual.'; }
  }

  // ---------- Tagihan
  function billForm(b) {
    const isNew = !b; b = b || { id: uid('B'), name: '', amount: '', dueDay: 10, cat: 'Internet', paidMonth: '', payVia: '', payTo: '', payNumber: '', note: '' };
    const paid = b.paidMonth === ym(todayStr());
    const body = field('Nama tagihan', inp('name', b.name, 'text', 'Contoh: Internet rumah')) +
      '<div class="f2">' + field('Jumlah', inp('amount', b.amount ? num(b.amount).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) + field('Jatuh tempo', sel('dueDay', Array.from({ length: 28 }, (_, i) => [i + 1, 'Tanggal ' + (i + 1)]), b.dueDay)) + '</div>' +
      field('Kategori', sel('cat', CATS.map((c) => c[0]), b.cat)) +
      '<div class="f2">' + field('Bayar lewat', sel('payVia', [['', 'Pilih']].concat(PAY_VIA), b.payVia || '')) + field('Bayar ke', inp('payTo', b.payTo, 'text', 'Contoh: penyedia internet')) + '</div>' +
      field('Nomor pelanggan atau rekening tujuan', inp('payNumber', b.payNumber, 'text', 'Contoh: nomor pelanggan', ' autocomplete="off" data-masked="1" style="-webkit-text-security:disc"') + '<div class="chips"><button type="button" class="chip" data-act="bill-num-toggle">Lihat nomor</button><button type="button" class="chip" data-act="bill-num-copy">Salin</button></div>') +
      field('Catatan', inp('note', b.note, 'text', 'Contoh: bayar sebelum jam 9 malam')) +
      '<div class="muted">Diingatkan di Beranda 3 hari sebelum jatuh tempo. Saat dicentang lunas, pengeluarannya otomatis tercatat di Keuangan.</div>' +
      '<button class="btn" data-act="bill-save">Simpan</button><div class="btns">' + shareBtn('bill-share', 'Kirim ke WhatsApp') + (!isNew ? (paid ? '<button class="btn ghost" data-act="bill-unpay">Batalkan lunas</button>' : '<button class="btn ghost" data-act="bill-pay" data-id="' + b.id + '">Tandai lunas</button>') : '') + '</div>' +
      (!isNew ? '<button class="btn danger" data-act="bill-del">Hapus tagihan</button>' : '');
    openSheet(isNew ? 'Tambah tagihan rutin' : b.name, body, (r) => { r.dataset.id = b.id; moneyInput(r, 'amount'); });
    S.formBill = b;
  }
  function billFromForm(r) { return { name: formVal(r, 'name'), amount: num(formVal(r, 'amount')), dueDay: num(formVal(r, 'dueDay')), cat: formVal(r, 'cat'), payVia: formVal(r, 'payVia'), payTo: formVal(r, 'payTo'), payNumber: formVal(r, 'payNumber'), note: formVal(r, 'note') }; }
  // ---------- Acara khusus
  function specialForm(s) {
    const isNew = !s; const y = new Date().getFullYear();
    s = s || { id: uid('K'), name: '', amount: '', from: todayStr(), to: '' };
    const used = isNew ? 0 : sum(list('tx').filter((t) => t.special === s.id));
    const body = '<div class="notice indigo">Anggaran acara khusus untuk momen setahun sekali, misalnya liburan keluarga, tahun ajaran baru, atau Ramadan dan Lebaran. Pengeluaran yang dicatat dengan acara ini dihitung terpisah.</div>' +
      field('Nama acara', inp('name', s.name, 'text', 'Contoh: Ramadan dan Lebaran ' + (y + 1))) + field('Anggaran', inp('amount', s.amount ? num(s.amount).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) +
      '<div class="f2">' + field('Mulai', inp('from', s.from, 'date')) + field('Selesai', inp('to', s.to, 'date')) + '</div>' +
      (!isNew ? '<div class="parsed"><span>Sudah terpakai</span><span>' + money(used) + '</span></div>' : '') +
      '<button class="btn" data-act="special-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="special-del">Hapus</button>' : '');
    openSheet(isNew ? 'Anggaran acara khusus' : s.name, body, (r) => { r.dataset.id = s.id; moneyInput(r, 'amount'); });
    S.formSpecial = s;
  }

  // ---------- Agenda
  function agendaForm(a, day) {
    const isNew = !a;
    a = a || { id: uid('A'), title: '', date: day || todayStr(), endDate: '', start: '', end: '', who: [duo() ? 'Berdua' : fam().A], location: '', link: '', dress: '', dressNote: '', bring: '', category: 'Keluarga', remind: '1 hari sebelumnya', repeat: 'Tidak', status: 'Terjadwal', notes: '' };
    const body = (isNew ? '<details class="card glass"><summary style="font-size:16px;font-weight:700;cursor:pointer">Paste dari WhatsApp</summary><div class="f" style="margin-top:10px">' + area('wa', '', 'Paste undangan atau pesan dari grup WhatsApp, isian di bawah terisi otomatis') + '<button class="chip" data-act="agenda-parse" style="align-self:flex-start">Isi otomatis</button></div></details>' : '') +
      '<div class="card glass">' + field('Nama agenda', inp('title', a.title, 'text', 'Contoh: Pernikahan sepupu')) +
      '<div class="f2">' + field('Tanggal', inp('date', a.date, 'date')) + field('Sampai tanggal', inp('endDate', a.endDate, 'date')) + '</div>' +
      '<div class="f2">' + field('Mulai', inp('start', a.start, 'time')) + field('Selesai', inp('end', a.end, 'time')) + '</div>' +
      field('Tempat', inp('location', a.location, 'text', 'Contoh: Gedung Serbaguna, Bogor')) + field('Link', inp('link', a.link, 'url', 'Undangan digital, lokasi peta, atau rapat online')) + '</div>' +
      '<div class="card glass">' + field('Untuk siapa', pickHtml('who', AG_WHO(), a.who || [], true)) + field('Dress code', pickHtml('dress', DRESS, a.dress)) +
      field('Catatan dress code', inp('dressNote', a.dressNote, 'text', 'Contoh: batik warna biru')) + field('Barang yang dibawa', inp('bring', a.bring, 'text', 'Contoh: amplop, kado, payung')) + '</div>' +
      '<div class="card glass"><div class="f2">' + field('Kategori', sel('category', AG_CATS, a.category)) + field('Pengingat', sel('remind', REMIND, a.remind)) + '</div>' +
      '<div class="f2">' + field('Ulangi', sel('repeat', REPEAT, a.repeat)) + field('Status', sel('status', AG_STATUS, a.status)) + '</div>' +
      field('Catatan', area('notes', a.notes, 'Contoh: berangkat dari rumah jam 09.30')) + '</div>' +
      '<div class="btns"><button class="btn" data-act="agenda-save">Simpan</button><button class="btn ghost" data-act="agenda-share">Bagikan ke WhatsApp</button></div>' +
      (!isNew ? '<div class="btns"><button class="btn ghost" data-act="agenda-dup">Duplikat</button><button class="btn danger" data-act="agenda-del">Hapus</button></div>' : '') +
      '<div class="muted">Pengingat tampil di Beranda. Kalau email pengingat di Sheet bersama dipasang, agenda hari ini juga dikirim lewat email setiap pagi.</div>';
    openSheet(isNew ? 'Tambah agenda' : 'Ubah agenda', body, (r) => { r.dataset.id = a.id; });
    S.formAgenda = a;
  }
  function agendaFromForm(r) {
    const a = Object.assign({}, S.formAgenda);
    ['title', 'date', 'endDate', 'start', 'end', 'location', 'link', 'dressNote', 'bring', 'category', 'remind', 'repeat', 'status', 'notes'].forEach((k) => { a[k] = formVal(r, k); });
    a.who = pickVal(r, 'who'); if (!a.who.length) a.who = [duo() ? 'Berdua' : fam().A];
    a.dress = pickVal(r, 'dress');
    if (a.endDate && a.endDate <= a.date) a.endDate = '';
    return a;
  }
  function agendaText(a, day) {
    const d = day || a.date; const L = ['*' + a.title + '*', fmtLong(d) + (a.endDate ? ' sampai ' + fmtLong(addDays(d, daysBetween(a.date, a.endDate))) : '')];
    if (a.start) L.push('Jam ' + a.start.replace(':', '.') + (a.end ? ' sampai ' + a.end.replace(':', '.') : ''));
    if (a.location) L.push('Tempat: ' + a.location);
    if (a.link) L.push('Link: ' + a.link);
    if (a.dress) L.push('Dress code: ' + a.dress + (a.dressNote ? ', ' + a.dressNote : ''));
    if (a.bring) L.push('Bawa: ' + a.bring);
    if (a.who && a.who.length) L.push('Untuk: ' + a.who.join(', '));
    if (a.notes) L.push('Catatan: ' + a.notes);
    return L.join('\n');
  }

  // ---------- Tanggal penting
  function dateForm(d) {
    const isNew = !d; d = d || { id: uid('D'), name: '', kind: 'Ulang tahun', person: '', date: '', showYear: true };
    const body = field('Nama', inp('name', d.name, 'text', 'Contoh: Ulang tahun ' + (fam().kids[0] || fam().A))) +
      '<div class="f2">' + field('Jenis', sel('kind', DATE_KINDS, d.kind)) + field('Orang', inp('person', d.person, 'text', 'Contoh: ' + (fam().kids[0] || fam().A))) + '</div>' +
      field('Tanggal', inp('date', d.date, 'date')) +
      '<label class="switch"><span>Tampilkan usia atau tahun ke berapa</span><input type="checkbox" name="showYear"' + (d.showYear ? ' checked' : '') + ' style="width:22px;height:22px"></label>' +
      '<div class="muted">Diingatkan setiap tahun, 7 hari dan 1 hari sebelumnya, di Beranda dan email pengingat.</div>' +
      '<button class="btn" data-act="date-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="date-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah tanggal penting' : d.name, body, (r) => { r.dataset.id = d.id; });
    S.formDate = d;
  }
  function datesAll() {
    const t = todayStr(); const all = list('dates').map((d) => ({ d: d, on: nextDate(d, t) })).sort((a, b) => a.on.localeCompare(b.on));
    openSheet('Semua tanggal penting', (all.length ? all.map((x) => row(x.d.kind === 'Ulang tahun pernikahan' ? 'kenangan' : 'hiburan', dateLabel(x.d, x.on), fmtLong(x.on) + ' · ' + relDay(daysBetween(t, x.on)), '', 'date-open', ' data-id="' + x.d.id + '"')).join('') : '<div class="empty">Belum ada tanggal penting.</div>') + '<button class="btn" data-act="date-new">Tambah tanggal penting</button>');
  }
  // ---------- To-do
  function todoForm(x) {
    const isNew = !x; x = x || { id: uid('O'), title: '', who: duo() ? 'Berdua' : fam().A, category: 'Rumah', due: '', note: '', done: false };
    const body = field('To-do', inp('title', x.title, 'text', 'Contoh: Bayar internet rumah')) + field('Untuk siapa', pickHtml('who', WHO(), x.who)) +
      '<div class="f2">' + field('Kategori', sel('category', TODO_CATS, x.category)) + field('Tanggal', inp('due', x.due, 'date')) + '</div>' + field('Catatan', inp('note', x.note, 'text', 'Opsional')) +
      '<button class="btn" data-act="todo-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="todo-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah to-do' : 'Ubah to-do', body, (r) => { r.dataset.id = x.id; if (isNew) setTimeout(() => { const el = $('[name="title"]', r); if (el) el.focus(); }, 200); });
    S.formTodo = x;
  }
  // ---------- Notes
  function noteForm(n, plain) {
    const isNew = !n; n = n || { id: uid('N'), title: '', category: 'Dokumen', number: '', expiry: '', remindMonths: 6, detail: '', secret: false };
    const p = plain || { number: n.number || '', detail: n.detail || '' };
    const hasKey = !!store.get('key', '');
    const body = field('Judul', inp('title', n.title, 'text', 'Contoh: Paspor ' + fam().A)) + field('Kategori', sel('category', NOTE_CATS, n.category)) +
      field('Nomor', inp('number', p.number, 'text', 'Contoh: nomor paspor atau ID pelanggan', ' autocomplete="off"')) +
      '<div class="f2">' + field('Berlaku sampai', inp('expiry', n.expiry, 'date')) + field('Ingatkan', sel('remindMonths', [[1, '1 bulan sebelumnya'], [3, '3 bulan sebelumnya'], [6, '6 bulan sebelumnya'], [9, '9 bulan sebelumnya'], [12, '12 bulan sebelumnya']], n.remindMonths || 6)) + '</div>' +
      field('Keterangan', inp('detail', p.detail, 'text', duo() ? 'Contoh: atas nama ' + fam().B + ', kartu di dompet ' + fam().A : 'Contoh: kartu di dompet')) +
      '<label class="switch"><span>Rahasia, kunci dengan kata kunci keluarga</span><input type="checkbox" name="secret"' + (n.secret ? ' checked' : '') + (hasKey ? '' : ' disabled') + ' style="width:22px;height:22px"></label>' +
      (hasKey ? '<div class="muted">Notes rahasia tersimpan teracak di Sheet bersama. Hanya HP yang tahu kata kunci keluarga yang bisa membukanya.</div>' : '<div class="notice">Isi kata kunci rahasia keluarga di Pengaturan dulu untuk mengunci notes seperti paspor.</div>') +
      '<button class="btn" data-act="note-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="note-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah notes' : 'Ubah notes', body, (r) => { r.dataset.id = n.id; });
    S.formNote = n;
  }

  function mealForm(m, day) {
    const isNew = !m;
    m = m || { id: '', date: day || todayStr(), slot: slotNow(), who: S.cfg.user, foodId: '', name: '', portion: '', grams: 0, qty: 1, kcal: 0 };
    S.formMeal = Object.assign({}, m);
    S.mealPick = m.foodId ? FOODS.find((f) => f.id === m.foodId || f.id === 'WB-' + m.foodId) : null;
    S.mealOpt = S.mealPick ? Math.max(0, S.mealPick.opts.findIndex((o) => o.label === m.portion)) : 0;
    const other = S.cfg.user === fam().A ? fam().B : fam().A;
    const body = (isNew ? '' : (m.who !== S.cfg.user ? field('Catatan milik', '<div class="pick"><button type="button" class="on ' + role(m.who) + '">' + esc(m.who) + '</button></div>') : '')) +
      field('Waktu makan', pickHtml('slot', SLOTS, m.slot)) +
      '<div class="f"><label>Cari makanan</label><input class="in" name="q" type="search" placeholder="Contoh: nasi, soto ayam, pisang" autocomplete="off" value="' + esc(isNew ? '' : m.name) + '"><div class="muted">' + FOODS.length.toLocaleString('id-ID') + ' makanan dan minuman</div></div>' +
      '<div id="food-list" style="display:flex;flex-direction:column;gap:8px"></div>' +
      '<div id="food-pick"></div>' +
      '<details' + (m.foodId || isNew ? '' : ' open') + '><summary style="font-size:14px;font-weight:700;cursor:pointer">Makanan tidak ada di daftar</summary><div class="f2" style="margin-top:10px">' + field('Nama makanan', inp('cname', m.foodId ? '' : m.name, 'text', 'Contoh: kue buatan sendiri')) + field('Kalori per porsi', inp('ckcal', m.foodId ? '' : (num(m.kcal) / (num(m.qty) || 1) || ''), 'text', '0', ' inputmode="numeric"')) + '</div></details>' +
      field('Jumlah porsi', '<div class="chips" style="align-items:center"><button class="chip" data-act="qty" data-v="-0.5">−</button><b id="qty" style="font-size:18px;min-width:48px;text-align:center">' + String(m.qty || 1).replace('.', ',') + '</b><button class="chip" data-act="qty" data-v="0.5">+</button><span id="kcal-total" class="muted"></span></div>') +
      field('Tanggal', inp('date', m.date, 'date')) +
      (isNew && other ? '<label class="switch"><span>Makan bersama ' + esc(other) + ', catat juga untuknya</span><input type="checkbox" name="both" style="width:22px;height:22px"></label>' : '') +
      '<button class="btn" data-act="meal-save">Simpan</button>' + (!isNew ? '<button class="btn danger" data-act="meal-del">Hapus</button>' : '');
    openSheet(isNew ? 'Tambah makanan' : 'Ubah catatan makan', body, (r) => {
      const q = $('[name="q"]', r);
      const draw = () => {
        const res = findFoods(q.value.trim());
        $('#food-list', r).innerHTML = res.map((f) => '<button class="row glass" style="border-radius:18px;padding:10px" data-act="food-pick" data-id="' + esc(f.id) + '">' + tic(/minum/i.test(f.cat) ? 'air' : /buah|sayur/i.test(f.cat) ? 'grocery' : 'makan', 36) + '<span class="t"><b>' + esc(f.name) + '</b><small>' + esc(f.opts[0].label) + ' · ' + esc(f.cat) + (f.id100 ? '' : ' · data luar negeri') + '</small></span><span class="amt">' + Math.round(f.k100 * f.opts[0].g / 100) + ' kalori</span></button>').join('') + (q.value.trim().length >= 2 && !res.length ? '<div class="muted">Tidak ketemu. Coba kata lain, atau isi di bagian Makanan tidak ada di daftar.</div>' : '');
      };
      q.addEventListener('input', () => { S.mealPick = null; paintPick(r); draw(); });
      ['cname', 'ckcal'].forEach((n) => $('[name="' + n + '"]', r).addEventListener('input', () => paintPick(r)));
      r.addEventListener('change', (e) => { if (e.target.name === 'opt') { S.mealOpt = Number(e.target.value); if (S.mealOpt === -1) { const gEl = $('[name="grams"]', r); if (gEl) gEl.focus(); } paintPick(r); } });
      r.addEventListener('input', (e) => { if (e.target.name === 'grams') paintPick(r, true); });
      paintPick(r); if (!m.foodId) draw();
      if (isNew) setTimeout(() => { if (q.isConnected) q.focus(); }, 200);
    });
  }
  function mealGrams(r) {
    const p = S.mealPick; if (!p) return 0;
    if (S.mealOpt === -1) return num($('[name="grams"]', r) && $('[name="grams"]', r).value);
    return (p.opts[S.mealOpt] || p.opts[0]).g;
  }
  function mealKcal(r) {
    const qty = Number(S.formMeal.qty) || 1;
    if (S.mealPick) return Math.round(S.mealPick.k100 * mealGrams(r) / 100 * qty);
    return Math.round(num(formVal(r, 'ckcal')) * qty);
  }
  function paintPick(r, keepInput) {
    const p = S.mealPick; const box = $('#food-pick', r);
    if (!keepInput) {
      box.innerHTML = p ? '<div class="card glass">' + h2(p.name, 'meal-journal') +
        '<div class="muted">Per 100 gram: ' + Math.round(p.k100) + ' kalori, protein ' + String(r1(p.p100)).replace('.', ',') + ' gram, karbohidrat ' + String(r1(p.c100)).replace('.', ',') + ' gram, lemak ' + String(r1(p.f100)).replace('.', ',') + ' gram.' + (p.id100 ? '' : ' Data dari luar negeri, bisa berbeda dengan produk di Indonesia.') + '</div>' +
        field('Ukuran porsi', sel('opt', p.opts.map((o, i) => [i, o.label + (o.label.indexOf('gram') < 0 ? ' (' + o.g + ' gram)' : '')]).concat([[-1, 'Isi gram sendiri']]), S.mealOpt)) +
        (S.mealOpt === -1 ? field('Berat', inp('grams', S.formMeal.grams || '', 'text', 'gram', ' inputmode="numeric"')) : '') + '</div>' : '';
    }
    const t = $('#kcal-total', r); if (t) t.textContent = mealKcal(r) ? 'Total ' + mealKcal(r).toLocaleString('id-ID') + ' kalori' : '';
  }

  /* ---------- PIN: PBKDF2 dengan garam acak per HP, kunci bertahap ---------- */
  async function pinDigest(pin, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('everyday:' + S.cfg.user + ':' + pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: 120000, hash: 'SHA-256' }, base, 256);
    return b64(bits);
  }
  async function pinMake(pin) { const salt = b64(crypto.getRandomValues(new Uint8Array(16))); S.cfg.pinSalt = salt; S.cfg.pinHash = await pinDigest(pin, salt); S.cfg.pinV = 2; }
  async function pinOk(pin) {
    if (S.cfg.pinV !== 2) return AKHash.sha256('everyday:' + S.cfg.user + ':' + pin) === S.cfg.pinHash;
    const d = await pinDigest(pin, S.cfg.pinSalt); let diff = d.length ^ S.cfg.pinHash.length;
    for (let i = 0; i < d.length; i++) diff |= d.charCodeAt(i) ^ (S.cfg.pinHash.charCodeAt(i) || 0);
    return diff === 0;
  }
  function weakPin(p) {
    if (/^(\d)\1+$/.test(p)) return true;                                   // 111111
    if ('01234567890'.indexOf(p) >= 0 || '09876543210'.indexOf(p) >= 0) return true;   // 123456, 654321
    if (/^(\d\d)\1\1$/.test(p) || /^(\d{3})\1$/.test(p)) return true;         // 121212, 123123
    if (/^(\d)\1(\d)\2(\d)\3$/.test(p)) return true;                            // 112233
    return false;
  }
  const PIN_LEN = 6;
  const lockState = () => store.get('lock', { fails: 0, until: 0 });
  function lockWait() { const l = lockState(); return Math.max(0, Math.ceil((l.until - Date.now()) / 1000)); }
  function pinFail() {
    const l = lockState(); l.fails = (l.fails || 0) + 1;
    if (l.fails >= 5) l.until = Date.now() + Math.min(15 * 60, 30 * Math.pow(2, l.fails - 5)) * 1000;
    store.set('lock', l); return l.fails;
  }
  function pinPass() { store.set('lock', { fails: 0, until: 0 }); }
  const waitText = (sec) => sec >= 60 ? Math.ceil(sec / 60) + ' menit' : sec + ' detik';

  function askPin(title, onOk) {
    $('#dialog').innerHTML = '<h3>' + esc(title) + '</h3><input class="in" id="ask-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" style="text-align:center;font-size:22px;letter-spacing:.4em"><div class="btns"><button class="btn ghost" data-act="dlg-no">Batal</button><button class="btn" id="ask-ok">Buka</button></div>';
    $('#dialog-wrap').hidden = false;
    const inEl = $('#ask-pin'); setTimeout(() => { if (inEl.isConnected) inEl.focus(); }, 100);
    const go = async () => {
      const w = lockWait(); if (w) { inEl.value = ''; toast('Terlalu banyak salah. Coba lagi dalam ' + waitText(w) + '.'); return; }
      const v = inEl.value;
      if (await pinOk(v)) { pinPass(); $('#dialog-wrap').hidden = true; onOk(v); }
      else { inEl.value = ''; const f = pinFail(); toast(f >= 5 ? 'PIN salah ' + f + ' kali. Tunggu ' + waitText(lockWait()) + '.' : 'PIN salah.'); }
    };
    $('#ask-ok').onclick = go;
    inEl.addEventListener('input', () => { if (inEl.value.length === PIN_LEN) go(); });
  }


  /* ---------- Tanya jawab keamanan dan penyimpanan data ---------- */
  const FAQ = [
    ['Di mana data disimpan', [
      ['Di mana catatan everyday. disimpan?', 'Ada dua cara pakai. Di mode HP saja, semua catatan hanya ada di penyimpanan aplikasi di HP ini. Di mode Sheet bersama, catatan disimpan di Google Sheet milik kalian sendiri di Google Drive kalian, dan salinannya ada di HP supaya aplikasi tetap bisa dibuka tanpa internet.'],
      ['Di mana foto Memories disimpan?', 'Di mode Sheet bersama, foto masuk ke folder everyday. Memories di Google Drive kalian sendiri. Di mode HP saja, foto hanya ada di HP ini. Foto dikecilkan dulu sebelum disimpan.'],
      ['Apakah orang yang membagikan aplikasi ini bisa melihat dataku?', 'Tidak. Situs everyday. hanya mengirim tampilan aplikasinya ke HP. Catatanmu tidak lewat server lain: di mode HP saja catatan tidak keluar dari HP, dan di mode Sheet bersama catatan langsung dikirim dari HP ke Google Sheet di akun Google kalian sendiri.'],
      ['Apakah ada data yang dikirim ke pihak lain?', 'Catatan yang tersimpan tidak dikirim ke pihak lain. Yang diunduh dari luar hanya jenis huruf untuk tampilan dan program pembaca tulisan untuk Foto invoice, dan keduanya tidak membawa isi catatanmu. Satu pengecualian ada di Catat dengan suara: suaramu diubah menjadi tulisan oleh pengenal suara bawaan HP, yang bisa memproses suara di server Apple untuk iPhone atau Google untuk HP Android.'],
      ['Bagaimana dengan Catat dengan suara?', 'Ada dua cara: ikon mikrofon di dalam aplikasi, atau mikrofon di keyboard HP. Keduanya memakai pengenal suara bawaan HP dan browser, bukan milik everyday. Di iPhone, Apple yang memprosesnya, dan suara bisa dikirim ke server Apple. Di HP Android, Google yang memprosesnya. everyday. hanya menerima tulisannya, tidak merekam atau menyimpan suara, dan tidak ada catatan yang tersimpan sebelum kamu mengetuk Simpan. Kalau tidak mau memakai dikte, ketik saja catatannya.'],
      ['Siapa saja yang bisa melihat catatanku?', 'Di mode Sheet bersama, pasangan yang tersambung ke Sheet yang sama bisa melihat catatan bersama, seperti keuangan, agenda, dan tagihan. Google Sheet-nya hanya bisa dibuka oleh akun Google pemiliknya dan orang yang dia beri akses. Jurnal pribadi hanya ada di HP penulisnya dan terkunci dengan PIN.'],
      ['Apakah aplikasi bisa dipakai tanpa internet?', 'Bisa. Catatan baru tersimpan dulu di HP. Di mode Sheet bersama, catatan itu terkirim sendiri ke Sheet saat HP tersambung internet lagi.']
    ]],
    ['Kalau ada yang terjadi', [
      ['Kalau HP hilang atau aplikasi terhapus, bagaimana?', 'Di mode Sheet bersama, catatan tetap aman di Sheet. Pasang everyday. lagi, lalu sambungkan dengan URL aplikasi web dan kode rumah yang sama. Jurnal pribadi tidak ikut kembali karena hanya ada di HP lama. Di mode HP saja, catatan ikut hilang, kecuali kamu punya file cadangan.'],
      ['Apa yang menghapus data di HP?', 'Menghapus ikon everyday. dari layar utama, menghapus data situs di pengaturan browser, atau memilih Keluar dari HP ini di Pengaturan. Di mode HP saja, unduh cadangan dulu sebelum melakukan salah satunya.'],
      ['Bagaimana membuat cadangan?', 'Buka Pengaturan, lalu ketuk Unduh cadangan semua data. File cadangan berisi semua catatan, kecuali isi notes rahasia yang tetap teracak. File ini tidak dikunci, jadi simpan di tempat aman dan jangan dikirim ke orang lain.'],
      ['Kalau kode rumah bocor, apa yang harus dilakukan?', 'Ganti KODE_RUMAH di Code.gs dengan kode baru, simpan, lalu buka Kelola penerapan, Edit, dan Versi baru supaya URL-nya tetap sama. Setelah itu ketik kode rumah baru di Pengaturan di setiap HP. Kode lama langsung tidak bisa dipakai lagi.'],
      ['Kalau lupa PIN?', 'Di mode Sheet bersama, ketuk Lupa PIN di layar PIN, lalu ketik kode rumah untuk membuat PIN baru. Di mode HP saja, PIN tidak bisa dipulihkan, jadi data di HP itu harus dihapus.']
    ]],
    ['Pengaman di aplikasi', [
      ['Untuk apa PIN?', 'PIN 6 angka dipakai untuk membuka everyday. di HP ini. PIN tidak disimpan apa adanya: HP hanya menyimpan hasil acakannya, bukan PIN-nya. Salah 5 kali membuat aplikasi terkunci sementara, makin lama setiap salah lagi. Di mode Sheet bersama, salah 10 kali harus membuat PIN baru dengan kode rumah.'],
      ['Apakah catatan di HP dikunci atau diacak?', 'Jurnal pribadi diacak dengan PIN, dan notes rahasia seperti nomor paspor diacak dengan kata kunci rahasia keluarga. Catatan lain disimpan biasa di penyimpanan aplikasi, dan dilindungi oleh PIN everyday. serta kunci layar HP. Karena itu, pastikan HP memakai kunci layar.'],
      ['Untuk apa kode rumah?', 'Kode rumah dicek oleh Apps Script di akun Google kalian setiap kali HP membaca atau menulis Sheet. Siapa pun yang punya URL aplikasi web dan kode rumah bisa membuka data kalian, jadi bagikan keduanya hanya kepada pasangan. Salah kode berkali-kali membuat sambungan terkunci sementara.'],
      ['Kenapa Google bilang aplikasi ini belum diverifikasi?', 'Karena Apps Script itu dibuat sendiri di akun Google kalian, bukan aplikasi yang didaftarkan ke Google. Izin yang diminta dipakai oleh kode di akun kalian sendiri untuk Sheet, foto di Drive, dan, kalau dipasang, email pengingat dan Google Calendar.'],
      ['Apakah foto invoice dikirim ke internet?', 'Tidak. Tulisan di foto dibaca langsung di HP. Saat pertama dipakai, HP mengunduh program pembaca tulisannya. Foto invoice tidak diunggah dan tidak disimpan, yang tersimpan hanya catatan pengeluaran yang kamu pilih.'],
      ['Kapan everyday. terkunci sendiri?', 'Sesuai pilihan Kunci otomatis di Pengaturan, misalnya setelah 2 menit aplikasi ditutup. Kamu juga bisa mengetuk Kunci sekarang kapan saja.'],
      ['Bisakah angka disembunyikan?', 'Bisa. Ketuk ikon mata di atas layar untuk menyamarkan semua nominal, misalnya saat HP dilihat orang lain. Di Pengaturan ada pilihan supaya PIN diminta sebelum angka ditampilkan lagi.'],
      ['Apakah aplikasi mengirim pesan WhatsApp sendiri?', 'Tidak. Pesan hanya dibuat saat kamu mengetuk Bagikan, lalu kamu sendiri yang memilih penerimanya dan menekan kirim di WhatsApp.']
    ]]
  ];
  function faqBody() {
    const c = S.cfg;
    let h = '';
    if (c && c.mode) h += '<div class="card glass">' + h2('Di HP ini', 'privasi') + '<div class="muted">' + (c.mode === 'sheet' ? 'everyday. memakai mode Sheet bersama. Catatan disimpan di Google Sheet milik kalian dan salinannya ada di HP ini.' : 'everyday. memakai mode HP saja. Semua catatan hanya ada di HP ini, jadi unduh cadangan secara rutin.') + '</div></div>';
    FAQ.forEach((g) => {
      h += '<div class="muted faq-g">' + esc(g[0]) + '</div><div class="faq">' + g[1].map((q) => '<details class="glass"><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>').join('') + '</div>';
    });
    return h;
  }

  /* ============ 9. KATA KUNCI RAHASIA (ENKRIPSI) ============ */
  const b64 = (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function deriveKey(pass) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode('everyday.keluarga.v1'), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    return b64(await crypto.subtle.exportKey('raw', key));
  }
  async function getKey() { const raw = store.get('key', ''); if (!raw) return null; return crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function encrypt(obj) {
    const key = await getKey(); const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
    return b64(iv) + '.' + b64(ct);
  }
  async function decrypt(s) {
    const key = await getKey(); if (!key) throw new Error('nokey');
    const p = String(s).split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[0]) }, key, unb64(p[1]));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  /* ============ 10. WHATSAPP, EKSPOR ============ */
  function wa(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); }
  function dayText(day) {
    const L = ['*Agenda ' + fmtLong(day) + '*'];
    tripsOn(day).forEach((tr) => L.push('• ' + tr.name + ', hari ke-' + (daysBetween(tr.from, day) + 1)));
    datesOn(day).forEach((d) => L.push('• ' + dateLabel(d, day)));
    agendaOn(day).forEach((a) => L.push('• ' + (a.start ? a.start.replace(':', '.') + ' ' : '') + a.title + (a.location ? ', ' + a.location : '') + (a.dress ? ', dress code ' + a.dress : '')));
    if (L.length === 1) L.push('–');
    return L.join('\n') + '\n\nDari everyday.';
  }
  function exportCsv() {
    const m = S.month || ym(todayStr()); const tx = txMonth(m).sort((a, b) => a.date.localeCompare(b.date));
    const sp = {}; list('specials').forEach((s) => { sp[s.id] = s.name; });
    const q = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t) && typeof v !== 'number') t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = [['Tanggal', 'Kategori', 'Keterangan', 'Jumlah', 'Dibayar oleh', 'Dompet', 'Acara khusus', 'Cara catat']].concat(tx.map((t) => [t.date, t.cat, t.note, num(t.amount), t.who, t.wallet, sp[t.special] || '', t.source || '']));
    const csv = '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n');
    const name = 'everyday-pengeluaran-' + m + '.csv';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'text/csv' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast('File ' + name + ' sudah diunduh.');
  }
  function monthText() {
    const m = S.month || ym(todayStr()); const tx = txMonth(m); const byCat = {};
    tx.forEach((t) => { byCat[t.cat] = (byCat[t.cat] || 0) + num(t.amount); });
    return '*Pengeluaran ' + monthName(m) + '*\nTotal ' + rupiah(sum(tx)) + (budget() ? ' dari anggaran ' + rupiah(budget()) : '') + '\n' + Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).map((k) => '• ' + k + ': ' + rupiah(byCat[k])).join('\n') + '\n\nDari everyday.';
  }

  /* ============ 11. PENGATURAN ============ */
  function settingsSheet() {
    const c = S.cfg; const lim = catLimits();
    const body = '<div class="card glass">' + h2('Kamu', 'profil') + '<div class="parsed"><span>Masuk sebagai</span><span>' + esc(c.user) + '</span></div>' +
      '<div class="parsed"><span>Data</span><span>' + (c.mode === 'sheet' ? 'Sheet bersama' : 'HP ini saja') + '</span></div>' +
      (c.mode === 'sheet' ? '<div class="parsed"><span>Terakhir sinkron</span><span>' + (S.lastSync ? fmtShort(S.lastSync.slice(0, 10)) + ', ' + new Date(S.lastSync).toTimeString().slice(0, 5).replace(':', '.') : 'Belum') + '</span></div>' + (S.syncErr ? '<div class="notice">' + esc(S.syncErr) + '</div>' : '') + (S.queue.length ? '<div class="muted">' + S.queue.length + ' perubahan menunggu dikirim.</div>' : '') + '<button class="chip" data-act="sync-now" style="align-self:flex-start">Sinkron sekarang</button>' + field('Ganti kode rumah', '<input class="in" name="newtoken" type="password" autocomplete="off" placeholder="Sama persis dengan KODE_RUMAH di Code.gs">') + '<button class="chip" data-act="token-save" style="align-self:flex-start">Simpan kode rumah</button>' + '<div class="parsed"><span>Google Calendar</span><span>' + (store.get('calAt', '') ? 'Tersambung, ' + fmtShort(String(store.get('calAt')).slice(0, 10)) + ' ' + String(store.get('calAt')).slice(11, 16).replace(':', '.') : 'Belum disambungkan') + '</span></div><div class="muted">Agenda, perjalanan, tanggal penting, tagihan, dan perawatan rumah dikirim ke kalender everyday. di Google Calendar, lengkap dengan pengingat yang muncul sebagai notifikasi di HP.</div>' : '') +
      '<button class="switch" data-act="toggle-hide" style="width:100%">Sembunyikan angka<span class="tog' + (S.hide ? ' on' : '') + '"></span></button></div>' +
      '<div class="card glass">' + h2('Keluarga', 'berdua') + '<div class="parsed"><span>Pink</span><span>' + esc(fam().A) + '</span></div>' +
        (duo() ? '<div class="parsed"><span>Biru</span><span>' + esc(fam().B) + '</span></div>' : field('Nama pasangan, opsional', inp('partner', '', 'text', 'Nama panggilan')) + '<div class="muted">Isi kalau mau memakai everyday. berdua. Semua catatanmu tetap ada. Pasanganmu nanti menyambungkan HP-nya dengan URL aplikasi web dan kode rumah yang sama, lalu memilih namanya.</div><button class="btn ghost" data-act="partner-save">Simpan nama pasangan</button>') + field('Nama anak', inp('kids', fam().kids.join(', '), 'text', 'Pisahkan dengan koma')) + '<button class="btn ghost" data-act="kids-save">Simpan nama anak</button></div>' +
      '<div class="card glass">' + h2('Anggaran bulanan', 'tunai') + field('Total anggaran pengeluaran per bulan', inp('budget', budget() ? budget().toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) +
      '<details><summary style="font-size:14px;font-weight:700;cursor:pointer">Batas per kategori, opsional</summary><div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">' + CATS.map((k) => '<div class="f2" style="align-items:center"><span style="font-size:14px;font-weight:600">' + k[0] + '</span>' + inp('lim_' + k[0], lim[k[0]] ? num(lim[k[0]]).toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric" data-lim="' + k[0] + '"') + '</div>').join('') + '</div></details>' +
      '<button class="btn" data-act="budget-save">Simpan anggaran</button></div>' +
      '<div class="card glass">' + h2('Target kalori harian', 'meal-journal') + '<div class="' + (duo() ? 'f2' : '') + '">' + field(fam().A, inp('kcal_A', kcalTarget(fam().A), 'text', '1800', ' inputmode="numeric"')) + (duo() ? field(fam().B, inp('kcal_B', kcalTarget(fam().B), 'text', '2200', ' inputmode="numeric"')) : '') + '</div><div class="muted">Isi sesuai saran dokter atau ahli gizi kalian.</div><button class="btn ghost" data-act="kcal-save">Simpan target</button></div>' +
      '<div class="card glass">' + h2('Kata kunci rahasia keluarga', 'privasi') + '<div class="muted">Dipakai untuk mengunci notes rahasia seperti paspor. ' + (duo() ? 'Ketik kata kunci yang sama di HP ' + esc(fam().A) + ' dan HP ' + esc(fam().B) + '. ' : '') + 'Kata kunci tidak dikirim ke mana pun.</div>' +
      (store.get('key', '') ? '<div class="parsed"><span>Status</span><span>Sudah diisi di HP ini</span></div>' : '') + field(store.get('key', '') ? 'Ganti kata kunci di HP ini' : 'Kata kunci', '<input class="in" name="pass" type="password" autocomplete="new-password" placeholder="Minimal 8 huruf">') + '<button class="btn ghost" data-act="pass-save">Simpan kata kunci</button></div>' +
      '<div class="card glass">' + h2('Keamanan', 'pengaturan') +
      field('Kunci otomatis', sel('autolock', [[0, 'Langsung saat aplikasi ditutup'], [1, 'Setelah 1 menit'], [2, 'Setelah 2 menit'], [5, 'Setelah 5 menit'], [15, 'Setelah 15 menit']], autoLockMin())) +
      '<button class="switch" data-act="toggle-hidepin" style="width:100%">Minta PIN untuk menampilkan angka<span class="tog' + (store.get('hidePin', true) ? ' on' : '') + '"></span></button>' +
      '<div class="muted">PIN salah 5 kali membuat everyday. terkunci sementara, makin lama setiap salah lagi. Di mode Sheet bersama, salah 10 kali harus membuat PIN baru dengan kode rumah.</div>' +
      '<button class="btn ghost" data-act="faq">Tanya jawab keamanan dan data</button><button class="btn ghost" data-act="pin-change">Ganti PIN</button><button class="btn ghost" data-act="lock-now">Kunci sekarang</button>' +
      '<button class="btn ghost" data-act="backup">Unduh cadangan semua data</button>' + '<button class="btn danger" data-act="disconnect">Keluar dari HP ini</button></div>' +
      '<div class="muted" style="text-align:center">everyday. versi ' + VERSION + ' · Our Life, Our Plans, Our Journey.</div>';
    openSheet('Pengaturan', body, (r) => { const al = $('[name="autolock"]', r); if (al) al.addEventListener('change', () => { store.set('autolock', Number(al.value)); toast('Kunci otomatis diubah.'); }); moneyInput(r, 'budget'); $$('[data-lim]', r).forEach((el) => el.addEventListener('input', () => { const n = num(el.value); el.value = n ? n.toLocaleString('id-ID') : ''; })); });
  }
  function fabMenu() {
    const items = [['tx-new', 'todo', 'Catat pengeluaran'], ['paste-voice', 'smart-assistant', 'Catat dengan suara'], ['paste-text', 'ngobrol', 'Paste teks'], ['paste-photo', 'ewallet', 'Foto invoice'], ['agenda-new', 'kalender-bersama', 'Tambah agenda'], ['todo-new', 'todo', 'Tambah to-do'], ['meal-new', 'meal-journal', 'Catat makan'], ['date-new', 'agenda-keluarga', 'Tanggal penting'], ['note-new', 'rekening', 'Tambah notes'], ['trip-new', 'travel', 'Rencana perjalanan'], ['maint-new', 'home-maintenance', 'Perawatan rumah'], ['plan-new', 'meal-planner', 'Menu minggu ini'], ['grocery-new', 'grocery', 'Daftar belanja'], ['ex-new', 'exercise', 'Catat olahraga'], ['memory-new', 'kenangan', 'Tambah memories'], ['goal-new', 'family-goals', 'Family goal']];
    openSheet('Catat cepat', '<div class="grid3">' + items.map((x) => '<button class="quick glass" data-act="' + x[0] + '">' + icon(x[1], 44) + esc(x[2]) + '</button>').join('') + '</div>');
  }

  /* ============ 12. TOMBOL ============ */
  const A = {};
  A.go = (el) => { closeSheet(); location.hash = '#' + el.dataset.v; };
  A.close = closeSheet;
  A['dlg-no'] = () => { $('#dialog-wrap').hidden = true; };
  A['dlg-yes'] = () => { $('#dialog-wrap').hidden = true; const f = S.dlgYes; S.dlgYes = null; if (f) f(); };
  A['toggle-hide'] = () => { if (S.hide && store.get('hidePin', true)) { askPin('Masukkan PIN untuk menampilkan angka', () => { S.hide = false; store.set('hide', false); render(); if ($('#sheet .tog')) $('#sheet .tog').classList.remove('on'); }); return; } S.hide = !S.hide; store.set('hide', S.hide); render(); if (!$('#sheet-wrap').hidden && $('#sheet .tog')) $('#sheet .tog').classList.toggle('on', S.hide); };
  A.settings = settingsSheet;
  A['sync-now'] = () => sync(true);
  A.month = (el) => { S.month = addMonths(S.month || ym(todayStr()), Number(el.dataset.v)); render(); };
  A['fin-who'] = (el) => { S.finWho = el.dataset.v === 'Bersama' ? 'Berdua' : el.dataset.v; render(); };
  A['todo-filter'] = (el) => { S.todoFilter = el.dataset.v; render(); };
  A['note-filter'] = (el) => { S.noteFilter = el.dataset.v; render(); };
  A['cal-day'] = (el) => { S.calSel = el.dataset.v; S.calMonth = ym(el.dataset.v); render(); };
  A['cal-month'] = (el) => { S.calMonth = addMonths(S.calMonth || ym(S.calSel || todayStr()), Number(el.dataset.v)); S.calSel = S.calMonth + '-01'; render(); };
  A['cal-today'] = () => { S.calSel = todayStr(); S.calMonth = ym(S.calSel); render(); };
  A.print = () => window.print();
  A['export-csv'] = exportCsv;
  A['share-month'] = () => wa(monthText());
  A['share-day'] = (el) => wa(dayText(el.dataset.day));
  A['share-todos'] = () => wa('*' + berdua('To-do berdua', 'To-do') + '*\n' + list('todos').filter((x) => !x.done).sort(todoSort).map((x) => '• ' + x.title + (x.due ? ' (' + fmtMid(x.due) + ')' : '') + ' · ' + x.who).join('\n') + '\n\nDari everyday.');
  A.fab = fabMenu;
  // pengeluaran
  A['tx-new'] = () => txForm();
  A['rekon-del'] = (el) => {
    const x = byId('tx', el.dataset.id); if (!x) return;
    confirmBox('Hapus catatan yang kedua?', money(x.amount) + ' untuk ' + (x.note || x.cat) + ', ' + fmtMid(x.date) + '. Catatan pertamanya tetap ada.', 'Hapus', () => { removeRow('tx', x.id); toast('Catatan double dihapus.'); }, true);
  };
  A['rekon-notdup'] = (el) => { const c = rekonCfg(); if (c.notDup.indexOf(el.dataset.v) < 0) c.notDup = c.notDup.concat([el.dataset.v]).slice(-300); save('settings', c); toast('Ditandai bukan double.'); };
  A['rekon-ok'] = (el) => { const c = rekonCfg(); if (c.okAmt.indexOf(el.dataset.id) < 0) c.okAmt = c.okAmt.concat([el.dataset.id]).slice(-300); save('settings', c); toast('Ditandai sudah benar.'); };
  A['rekon-done'] = () => { const m = S.month || ym(todayStr()); const c = rekonCfg(); c.done = Object.assign({}, c.done || {}, { [m]: todayStr() }); save('settings', c); toast('Rekon ' + monthName(m) + ' sudah ditandai.'); };
  A['fin-detail'] = (el) => {
    const m = S.month || ym(todayStr()); const wf = S.finWho; const cat = el.dataset.v || '';
    const all = txMonth(m, wf); const tx = cat ? all.filter((t) => (t.cat || 'Lainnya') === cat) : all;
    const who = !wf || wf === 'Semua' ? '' : ' oleh ' + wf;
    let b = '<div class="parsed" style="font-size:15px"><span><b>' + tx.length + ' catatan' + esc(who) + '</b></span><b>' + money(sum(tx)) + '</b></div>';
    if (!cat && tx.length) {
      const by = {}; tx.forEach((t) => { const k = t.cat || 'Lainnya'; by[k] = (by[k] || 0) + num(t.amount); });
      b += '<div class="card glass">' + h2('Per kategori', 'laporan') + Object.keys(by).sort((a, c) => by[c] - by[a]).map((k) => row(catIcon(k), k, Math.round(by[k] / (sum(tx) || 1) * 100) + ' persen', money(by[k]), 'fin-detail', ' data-v="' + esc(k) + '"')).join('') + '</div>';
    }
    let lastD = ''; let l = '';
    tx.slice().sort((a, c) => (c.date + (c.updatedAt || '')).localeCompare(a.date + (a.updatedAt || ''))).forEach((x) => {
      if (x.date !== lastD) { l += '<div class="muted" style="font-weight:700;margin-top:4px">' + fmtMid(x.date) + '</div>'; lastD = x.date; }
      l += row(catIcon(x.cat), x.note || x.cat, [x.cat, x.wallet, x.who].filter(Boolean).join(' · '), '-' + money(x.amount), 'tx-open', ' data-id="' + x.id + '"');
    });
    b += '<div class="card glass">' + h2('Daftar catatan', 'laporan') + (l || '<div class="empty">Belum ada catatan.</div>') + '<div class="muted">Ketuk catatan untuk mengubah atau menghapusnya.</div></div>';
    openSheet((cat || 'Pengeluaran') + ', ' + monthName(m), b);
  };
  A['tx-open'] = (el) => { const x = byId('tx', el.dataset.id); if (x) txForm(x); };
  A['tx-save'] = () => { const r = $('#sheet'); const x = txFromForm(r); if (!x.amount) { toast('Isi jumlah yang keluar dulu.'); return; } if (S.formTx.source !== 'Ketik manual' && S.formTx.merchant && S.formTx.cat !== x.cat) learn(S.formTx.merchant, x.cat); save('tx', x); closeSheet(); toast('Tersimpan ' + rupiah(x.amount) + ' untuk ' + x.cat + '.'); };
  A['tx-del'] = () => confirmBox('Hapus catatan ini?', berdua('Catatan pengeluaran ini hilang dari HP kalian berdua.', 'Catatan pengeluaran ini akan dihapus.'), 'Hapus', () => { removeRow('tx', S.formTx.id); closeSheet(); toast('Catatan dihapus.'); }, true);
  A['tx-share'] = () => wa(txText(txFromForm($('#sheet'))));
  A.paste = (el) => { const v = el.dataset.v; if (v === 'manual') txForm(); else pasteForm(v); };
  A['paste-text'] = () => pasteForm('text');
  A['paste-photo'] = () => pasteForm('photo');
  A.clip = async () => { try { const t = await navigator.clipboard.readText(); const ta = $('#sheet [name="raw"]'); ta.value = t; showParsed($('#sheet'), t, 'Paste teks'); } catch (e) { toast('Tekan lama kotak teks, lalu pilih Tempel dari menu HP.'); } };
  A['parsed-save'] = () => { const p = S.parsed; const x = { id: uid('T'), amount: p.amount, cat: p.cat, who: S.cfg.user, wallet: p.wallet, date: p.date, note: p.merchant || '', special: '', source: p.source, merchant: p.merchant || '' }; save('tx', x); closeSheet(); toast('Tersimpan ' + rupiah(x.amount) + ' untuk ' + x.cat + '.'); };

  /* ---------- Catat dengan suara: dikte HP menjadi tulisan, lalu dibaca menjadi beberapa catatan ---------- */
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MIC_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0"></path><path d="M12 18v3"></path></svg>';
  function voiceForm() {
    const body = segTx('voice') +
      '<div class="muted">Ceritakan pengeluaranmu seperti sedang ngobrol, boleh beberapa hari sekaligus. Contoh: Kemarin bensin 50 ribu, makan siang 35 ribu. Hari Rabu belanja sayur 200 ribu.</div>' +
      '<div class="notice voice-tip">Ketuk ikon mikrofon di dalam kotak, lalu mulai bicara dalam Bahasa Indonesia. Ketuk lagi kalau sudah selesai. Bisa juga ketuk kotaknya dan pakai mikrofon di keyboard.</div>' +
      '<div class="f"><label>Yang kamu ucapkan</label><div class="voice-wrap"><textarea class="in voice-box" name="raw" placeholder="Tulisan dari suaramu muncul di sini. Bisa juga diketik atau diperbaiki langsung."></textarea>' +
      '<button type="button" class="voice-mic" id="voice-mic" data-act="voice-mic" aria-label="Mulai bicara">' + MIC_SVG + '</button></div><div class="muted voice-state" id="voice-state" role="status" aria-live="polite"></div></div>' +
      '<div id="parsed"></div>' +
      '<div class="muted" style="text-align:center">Suara diubah menjadi tulisan oleh pengenal suara bawaan HP dan browser: Apple di iPhone, Google di HP Android. Suaramu bisa diproses di server mereka. everyday. hanya menerima tulisannya dan tidak menyimpan suara. Tidak ada yang tersimpan sebelum kamu mengetuk Simpan.</div>';
    S.voice = { items: [], edited: false };
    openSheet('Catat dengan suara', body, (r) => {
      const ta = $('[name="raw"]', r); let tm = 0;
      ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { if (!S.voice.edited) showVoice(r, ta.value); }, 350); });
      $('#parsed', r).addEventListener('input', () => { S.voice.edited = true; });
      $('#parsed', r).addEventListener('change', () => { S.voice.edited = true; });
    });
  }
  function showVoice(r, text) {
    const box = $('#parsed', r); if (!box) return;
    const res = EDParse.spoken(text, { today: todayStr(), learned: learned() });
    const items = res.items; S.voice.items = items; S.voice.edited = false;
    if (!text.trim()) { box.innerHTML = ''; return; }
    if (!items.length) { box.innerHTML = '<div class="notice">Belum ada pengeluaran yang terbaca. Sebutkan barang dan jumlahnya, misalnya parkir 5 ribu.</div>'; return; }
    const since = addDays(todayStr(), -120); const old = list('tx').filter((t) => t.date >= since);
    items.forEach((x) => { x.dup = !!x.amount && old.some((t) => num(t.amount) === x.amount && t.date === x.date); });
    const ok = items.filter((x) => x.amount && x.note && !x.dup).length;
    box.innerHTML = '<div class="card glass">' + h2('Terbaca ' + items.length + ' catatan', '', 'cek dulu sebelum disimpan') +
      items.map((x, i) => {
        const warn = x.flags.slice(); if (x.dup) warn.unshift('Sepertinya sudah pernah dicatat');
        return '<div class="ord"><label class="ord-top"><input type="checkbox" name="vck-' + i + '"' + (x.amount && x.note && !x.dup ? ' checked' : '') + '><span class="t"><b>' + esc(fmtMid(x.date)) + (x.dateGuess ? ', hari ini' : '') + '</b>' +
          (warn.length ? '<small class="ord-warn">' + esc(warn.join('. ')) + '</small>' : '<small>' + (x.dateGuess ? 'Tanggal tidak disebut, jadi diisi hari ini' : 'Dari kata ' + esc(x.dateSaid)) + '</small>') + '</span></label>' +
          field('Keterangan', inp('vnote-' + i, x.note, 'text', 'Contoh: bensin')) +
          '<div class="f2">' + field('Jumlah', inp('vamt-' + i, x.amount ? x.amount.toLocaleString('id-ID') : '', 'text', 'Rp0', ' inputmode="numeric"')) + field('Kategori', sel('vcat-' + i, CATS.map((c) => c[0]), x.cat)) + '</div>' +
          '<div class="f2">' + field('Tanggal', inp('vdate-' + i, x.date, 'date')) + field('Dompet', sel('vwal-' + i, WALLETS(), x.wallet ? wal(x.wallet) : DW())) + '</div></div>';
      }).join('') +
      '<div class="muted">Yang belum jelas jumlah atau keperluannya, atau sepertinya sudah tercatat, tidak dicentang. Kalau kamu mengubah isian di sini, tulisan di atas tidak dibaca ulang sampai kamu mengetuk Baca ulang.</div></div>' +
      '<div class="btns"><button class="btn" data-act="voice-save">Simpan yang dicentang' + (ok ? ' (' + ok + ')' : '') + '</button><button class="btn ghost" data-act="voice-reread">Baca ulang</button></div>';
    dateHints(box); items.forEach((x, i) => moneyInput(box, 'vamt-' + i));
  }
  let recog = null, micSeq = 0;
  const KEYBOARD_TIP = 'Cara lain: ketuk tombol Pakai mikrofon keyboard, lalu ketuk ikon mikrofon di keyboard. Kalau hasilnya bahasa Inggris, ketuk ikon bola dunia di keyboard sampai Bahasa Indonesia yang aktif.';
  const MIC_WHY = {
    'tidak-tersedia': 'Browser ini tidak menyediakan pengenal suara untuk aplikasi.',
    'izin-ditolak': 'Izin mikrofon untuk everyday. ditolak. Izinkan mikrofon di pengaturan HP, lalu coba lagi.',
    'layanan-ditolak': 'Layanan pengenal suara tidak mengizinkan aplikasi ini. Di aplikasi yang dipasang di layar utama iPhone, Apple sering belum mengizinkannya. Pastikan juga Siri dan Aktifkan Dikte (Enable Dictation) menyala di Pengaturan, Umum, Papan Ketik.',
    'bahasa-tidak-tersedia': 'Bahasa Indonesia tidak tersedia untuk pengenal suara di HP ini. everyday. tidak beralih ke bahasa lain.',
    'jaringan': 'Pengenal suara butuh internet dan sambungannya terputus.',
    'mikrofon-sibuk': 'Mikrofon sedang dipakai aplikasi lain atau tidak ditemukan.',
    'tidak-ada-suara': 'Mikrofon menyala, tetapi tidak ada suara yang tertangkap.',
    'tidak-mulai': 'Mikrofon tidak mulai mendengar setelah 8 detik.',
    'berhenti-tanpa-hasil': 'Pengenal suara langsung berhenti tanpa hasil. Ini sering terjadi di aplikasi yang dipasang di layar utama iPhone.',
    'diam': 'Mikrofon menyala 10 detik, tetapi tidak ada kata yang terbaca.',
    'gagal-mulai': 'Pengenal suara menolak dimulai.',
    'lainnya': 'Pengenal suara berhenti karena kesalahan.'
  };
  function micUi(on, msg, bad, code, trail) {
    const b = $('#voice-mic'); if (b) { b.classList.toggle('on', !!on); b.setAttribute('aria-label', on ? 'Berhenti mendengar' : 'Mulai bicara'); }
    const st = $('#voice-state'); if (!st) return;
    if (msg != null) {
      st.classList.toggle('bad', !!bad);
      st.innerHTML = esc(msg) + (code ? '<span class="voice-code">Kode: ' + esc(code) + (trail && trail.length ? ' · urutan: ' + esc(trail.join(', ')) : '') + '</span><button type="button" class="chip" data-act="voice-keyboard">Pakai mikrofon keyboard</button>' : '');
    }
  }
  function micStop(msg, bad, code) {
    const x = recog; recog = null;
    if (x) {
      x._done = true; clearTimeout(x._t1); clearTimeout(x._t2); clearTimeout(x._t3);
      ['onstart', 'onaudiostart', 'onsoundstart', 'onspeechstart', 'onresult', 'onerror', 'onend', 'onnomatch'].forEach((k) => { try { x[k] = null; } catch (e) {} });
      try { x.abort(); } catch (e) { try { x.stop(); } catch (e2) {} }
    }
    micUi(false, msg, bad, code ? code + (x && x._err && code === 'lainnya' ? ' (' + x._err + ')' : '') : '', x ? x._trail : null);
  }
  const micFail = (code) => micStop(MIC_WHY[code] + ' ' + KEYBOARD_TIP, true, code);
  // Hasil dari iPhone kadang berisi kalimat yang sama berulang dan makin panjang. Ambil yang terpanjang saja.
  function joinHeard(list) {
    const out = [];
    list.forEach((t) => { t = String(t || '').trim(); if (!t) return; const last = out[out.length - 1];
      if (last && t.toLowerCase().indexOf(last.toLowerCase()) === 0) out[out.length - 1] = t; else if (!(last && last.toLowerCase().indexOf(t.toLowerCase()) === 0)) out.push(t); });
    return out.join(' ');
  }
  // Lepas mikrofon kalau aplikasi ke latar belakang atau lembar ditutup.
  document.addEventListener('visibilitychange', () => { if (document.hidden && recog) micStop('Berhenti mendengar karena aplikasi ditutup sebentar. Ketuk mikrofon lagi untuk melanjutkan.'); });
  window.addEventListener('pagehide', () => { if (recog) micStop(null); });
  A['voice-keyboard'] = () => { micStop(null); const ta = $('#sheet [name="raw"]'); if (ta) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} } };
  A['voice-mic'] = () => {
    if (recog) { const h = recog._heard; micStop(h ? 'Selesai mendengar. Cek catatan di bawah.' : 'Berhenti mendengar.'); return; }
    const r = $('#sheet'); const ta = $('[name="raw"]', r); if (!ta) return;
    const C = SR();
    if (!C) { micStop(MIC_WHY['tidak-tersedia'] + ' ' + KEYBOARD_TIP, true, 'tidak-tersedia'); return; }
    let rec; try { rec = new C(); } catch (e) { micStop(MIC_WHY['gagal-mulai'] + ' ' + KEYBOARD_TIP, true, 'gagal-mulai'); return; }
    rec._id = ++micSeq; rec._heard = false; rec._trail = []; recog = rec;
    const mine = () => recog === rec && !rec._done;
    // Sesi baru setiap kali, selalu bahasa Indonesia. Di iPhone satu kalimat per sesi lebih stabil.
    try { rec.lang = 'id-ID'; rec.continuous = !isIos(); rec.interimResults = true; rec.maxAlternatives = 1; } catch (e) {}
    const base = ta.value.trim() ? ta.value.replace(/\s*$/, ' ') : '';
    const note = (ev) => { if (rec._trail.length < 8) rec._trail.push(ev); };
    const idle = () => { clearTimeout(rec._t3); rec._t3 = setTimeout(() => { if (!mine()) return; if (rec._heard) micStop('Selesai mendengar. Cek catatan di bawah.'); else micFail('diam'); }, rec._heard ? 5000 : 10000); };
    rec._t1 = setTimeout(() => { if (mine() && !rec._started) micFail('tidak-mulai'); }, 8000);
    rec.onstart = () => { note('mulai'); if (!mine()) return; rec._started = true; clearTimeout(rec._t1); micUi(true, 'Mendengarkan dalam Bahasa Indonesia. Silakan bicara, lalu ketuk mikrofon lagi kalau sudah selesai.'); idle(); };
    rec.onaudiostart = () => { note('audio'); if (!mine()) return; rec._started = true; clearTimeout(rec._t1); };
    rec.onspeechstart = () => { note('bicara'); if (mine()) idle(); };
    rec.onresult = (e) => {
      note('hasil'); if (!mine()) return; rec._started = true; clearTimeout(rec._t1); rec._heard = true;
      const fin = [], tmp = [];
      for (let i = 0; i < e.results.length; i++) { const t = e.results[i][0] ? e.results[i][0].transcript : ''; (e.results[i].isFinal ? fin : tmp).push(t); }
      ta.value = base + joinHeard(fin.concat(tmp)); micUi(true, 'Mendengarkan. Ketuk mikrofon lagi kalau sudah selesai.');
      if (!S.voice.edited) showVoice(r, ta.value); idle();
    };
    rec.onerror = (e) => {
      const c = (e && e.error) || 'unknown'; note('error ' + c); if (!mine()) return; rec._err = c;
      if (c === 'aborted') return;
      if (c === 'no-speech' && rec._heard) { micStop('Selesai mendengar. Cek catatan di bawah.'); return; }
      micFail({ 'not-allowed': 'izin-ditolak', 'service-not-allowed': 'layanan-ditolak', 'language-not-supported': 'bahasa-tidak-tersedia', 'bad-grammar': 'lainnya', network: 'jaringan', 'audio-capture': 'mikrofon-sibuk', 'no-speech': 'tidak-ada-suara' }[c] || 'lainnya');
    };
    rec.onend = () => {
      note('selesai'); if (!mine()) return;
      if (rec._heard) micStop('Selesai mendengar. Ketuk mikrofon lagi untuk menambah. Cek catatan di bawah.');
      else micFail(rec._err === 'aborted' ? 'lainnya' : 'berhenti-tanpa-hasil');
    };
    rec._t2 = setTimeout(() => { if (mine()) micStop('Berhenti setelah 2 menit. Ketuk mikrofon lagi untuk melanjutkan.'); }, 120000);
    micUi(true, 'Menyiapkan mikrofon. Kalau HP meminta izin, pilih Izinkan.');
    try { rec.start(); } catch (e) { rec._err = e && e.name; micFail('gagal-mulai'); }
  };
  A['voice-reread'] = () => { const r = $('#sheet'); const ta = $('[name="raw"]', r); if (ta) showVoice(r, ta.value); };
  A['voice-save'] = () => {
    const r = $('#sheet'); const v = S.voice; if (!v || !v.items.length) return;
    let n = 0, tot = 0, miss = 0;
    v.items.forEach((x, i) => {
      const cb = $('[name="vck-' + i + '"]', r); if (!cb || !cb.checked) return;
      const amt = num(formVal(r, 'vamt-' + i)); const note = formVal(r, 'vnote-' + i);
      if (!amt) { miss++; return; }
      const cat = formVal(r, 'vcat-' + i) || 'Lainnya';
      save('tx', { id: uid('T'), amount: amt, cat: cat, who: S.cfg.user, wallet: formVal(r, 'vwal-' + i) || DW(), date: formVal(r, 'vdate-' + i) || todayStr(), note: note, special: '', source: 'Suara', merchant: '' });
      if (note) learn(note, cat);
      n++; tot += amt;
    });
    if (miss && !n) { toast('Isi jumlahnya dulu untuk catatan yang dicentang.'); return; }
    if (!n) { toast('Centang dulu catatan yang mau disimpan.'); return; }
    micStop(null); closeSheet(); toast(n + ' catatan tersimpan, total ' + rupiah(tot) + '.' + (miss ? ' ' + miss + ' catatan tanpa jumlah dilewati.' : ''));
  };
  A['paste-voice'] = () => pasteForm('voice');
  A['orders-save'] = () => {
    const r = $('#sheet'); const o = S.orders; if (!o) return;
    const date = formVal(r, 'odate') || todayStr(); const wallet = formVal(r, 'owallet') || 'Dompet digital';
    let n = 0, tot = 0;
    o.list.forEach((x, i) => {
      const cb = $('[name="ord-' + i + '"]', r); if (!cb || !cb.checked) return;
      const cat = formVal(r, 'ocat-' + i) || x.cat || 'Lainnya'; const amt = num(formVal(r, 'oamt-' + i));
      if (!amt) return;
      const shop = formVal(r, 'oshop-' + i), item = formVal(r, 'oitem-' + i);
      save('tx', { id: uid('T'), amount: amt, cat: cat, who: S.cfg.user, wallet: wallet, date: date, note: o.market + ': ' + [shop, item].filter(Boolean).join(', ').slice(0, 120), special: '', source: o.source, merchant: o.market });
      if (shop) learn(shop, cat);
      n++; tot += amt;
    });
    if (!n) { toast('Centang dulu pesanan yang mau disimpan.'); return; }
    closeSheet(); toast(n + ' pesanan tersimpan, total ' + rupiah(tot) + '.');
  };
  A['parsed-edit'] = () => { const p = S.parsed; txForm(null, { amount: p.amount, cat: p.cat, wallet: p.wallet, date: p.date, note: p.merchant || '', source: p.source, merchant: p.merchant || '' }); };
  // tagihan
  A['bill-new'] = () => billForm();
  A['bill-open'] = (el) => { const b = byId('bills', el.dataset.id); if (b) billForm(b); };
  A['bill-save'] = () => { const r = $('#sheet'); const b = Object.assign({}, S.formBill, billFromForm(r)); if (!b.name) { toast('Isi nama tagihan dulu.'); return; } save('bills', b); closeSheet(); toast('Tagihan ' + b.name + ' tersimpan.'); };
  A['bill-pay'] = (el) => {
    const b = byId('bills', el.dataset.id || S.formBill.id); if (!b) return;
    confirmBox('Tandai ' + b.name + ' lunas?', 'Pengeluaran ' + rupiah(b.amount) + ' tercatat hari ini di Keuangan, kategori ' + b.cat + '.', 'Tandai lunas', () => {
      save('tx', { id: uid('T'), amount: num(b.amount), cat: b.cat, who: S.cfg.user, wallet: DW(), date: todayStr(), note: b.name, special: '', source: 'Tagihan', bill: b.id });
      save('bills', Object.assign({}, b, { paidMonth: ym(todayStr()), paidAt: todayStr(), paidBy: S.cfg.user })); closeSheet(); toast(b.name + ' lunas.');
    });
  };
  A['bill-unpay'] = () => unpayBill(S.formBill);
  A['bill-del'] = () => confirmBox('Hapus tagihan ini?', 'Catatan pengeluaran yang sudah ada tidak ikut terhapus.', 'Hapus', () => { removeRow('bills', S.formBill.id); closeSheet(); }, true);
  // acara khusus
  A['special-new'] = () => specialForm();
  A['special-open'] = (el) => { const s = byId('specials', el.dataset.id); if (s) specialForm(s); };
  A['special-save'] = () => { const r = $('#sheet'); const s = Object.assign({}, S.formSpecial, { name: formVal(r, 'name'), amount: num(formVal(r, 'amount')), from: formVal(r, 'from'), to: formVal(r, 'to') }); if (!s.name) { toast('Isi nama acara dulu.'); return; } save('specials', s); closeSheet(); };
  A['special-del'] = () => confirmBox('Hapus anggaran acara ini?', 'Catatan pengeluarannya tetap ada di Keuangan.', 'Hapus', () => { removeRow('specials', S.formSpecial.id); closeSheet(); }, true);
  // agenda
  A['agenda-new'] = (el) => { agendaForm(null, el && el.dataset.day); const c = el && el.dataset.cat; const se = $('#sheet [name="category"]'); if (c && se && AG_CATS.indexOf(c) >= 0) se.value = c; };
  A['agenda-open'] = (el) => { const a = byId('agenda', el.dataset.id); if (a) { S.agendaDay = el.dataset.day; agendaForm(a); } };
  A['agenda-save'] = () => { const a = agendaFromForm($('#sheet')); if (!a.title || !a.date) { toast('Isi nama agenda dan tanggalnya dulu.'); return; } save('agenda', a); closeSheet(); S.calSel = a.date; S.calMonth = ym(a.date); toast('Agenda ' + a.title + ' tersimpan.'); };
  A['agenda-share'] = () => { const a = agendaFromForm($('#sheet')); if (!a.title) { toast('Isi nama agenda dulu.'); return; } wa(agendaText(a, S.agendaDay && a.repeat !== 'Tidak' ? S.agendaDay : a.date) + '\n\nDari everyday.'); };
  A['agenda-dup'] = () => { const a = agendaFromForm($('#sheet')); a.id = uid('A'); a.status = 'Terjadwal'; S.formAgenda = a; agendaForm(Object.assign({}, a, { title: a.title }), null); S.formAgenda = a; $('#sheet').dataset.id = a.id; $('#sheet .sheet-head h3').textContent = 'Duplikat agenda'; toast('Ubah tanggalnya, lalu simpan.'); };
  A['agenda-del'] = () => confirmBox('Hapus agenda ini?', berdua('Agenda hilang dari kalender kalian berdua.', 'Agenda akan dihapus dari kalender.'), 'Hapus', () => { removeRow('agenda', S.formAgenda.id); closeSheet(); }, true);
  A['agenda-parse'] = () => {
    const r = $('#sheet'); const raw = formVal(r, 'wa'); if (!raw) { toast('Paste pesannya dulu.'); return; }
    const p = window.AKParser.parse(raw, new Date());
    const set = (k, v) => { if (v) { const el = $('[name="' + k + '"]', r); if (el) el.value = v; } };
    set('title', p.title); set('date', p.date); set('endDate', p.endDate); set('start', p.start); set('end', p.end); set('location', p.location); set('link', p.link);
    set('bring', (p.bring || []).join(', ')); set('dressNote', p.dressNote); set('notes', p.notes);
    const cat = { School: 'Sekolah', Work: 'Pekerjaan', Family: 'Keluarga', Personal: 'Pribadi' }[p.category]; if (cat) set('category', cat);
    const dr = DRESS_MAP[p.dress]; if (dr) $$('[data-pick="dress"] button', r).forEach((b) => b.classList.toggle('on', b.dataset.v === dr));
    toast(p.found && p.found.length ? 'Terisi otomatis. Cek lagi sebelum simpan.' : 'Belum banyak yang terbaca, isi manual ya.');
  };
  // tanggal penting
  A['date-new'] = () => dateForm();
  A['dates-all'] = datesAll;
  A['date-open'] = (el) => { const d = byId('dates', el.dataset.id); if (d) dateForm(d); };
  A['date-save'] = () => { const r = $('#sheet'); const d = Object.assign({}, S.formDate, { name: formVal(r, 'name'), kind: formVal(r, 'kind'), person: formVal(r, 'person'), date: formVal(r, 'date'), showYear: formVal(r, 'showYear') }); if (!d.name || !d.date) { toast('Isi nama dan tanggalnya dulu.'); return; } save('dates', d); closeSheet(); toast(d.name + ' tersimpan.'); };
  A['date-del'] = () => confirmBox('Hapus tanggal penting ini?', 'Pengingatnya juga berhenti.', 'Hapus', () => { removeRow('dates', S.formDate.id); closeSheet(); }, true);
  // to-do
  A['todo-new'] = () => todoForm();
  A['todo-open'] = (el) => { const x = byId('todos', el.dataset.id); if (x) todoForm(x); };
  A['todo-toggle'] = (el) => { const x = byId('todos', el.dataset.id); if (!x) return; save('todos', Object.assign({}, x, { done: !x.done, doneAt: !x.done ? nowIso() : '' })); };
  A['todo-save'] = () => { const r = $('#sheet'); const x = Object.assign({}, S.formTodo, { title: formVal(r, 'title'), who: pickVal(r, 'who') || (duo() ? 'Berdua' : fam().A), category: formVal(r, 'category'), due: formVal(r, 'due'), note: formVal(r, 'note') }); if (!x.title) { toast('Isi to-do dulu.'); return; } save('todos', x); closeSheet(); };
  A['todo-del'] = () => { removeRow('todos', S.formTodo.id); closeSheet(); };
  // notes
  A['note-new'] = () => noteForm();
  A['note-open'] = async (el) => {
    const n = byId('notes', el.dataset.id); if (!n) return;
    if (!n.secret) { noteForm(n); return; }
    askPin('Masukkan PIN untuk membuka notes rahasia', async () => { try { noteForm(n, await decrypt(n.enc)); } catch (e) { toast('Kata kunci rahasia di HP ini belum diisi atau berbeda.'); } });
  };
  A['note-reveal'] = (el) => {
    const n = byId('notes', el.dataset.id); if (!n) return; S.reveal = S.reveal || {};
    if (S.reveal[n.id]) { delete S.reveal[n.id]; render(); return; }
    if (!n.secret) { S.reveal[n.id] = { number: n.number }; render(); return; }
    askPin('Masukkan PIN untuk melihat nomor', async () => { try { S.reveal[n.id] = await decrypt(n.enc); render(); setTimeout(() => { if (S.reveal) delete S.reveal[n.id]; render(); }, 30000); } catch (e) { toast('Kata kunci rahasia di HP ini belum diisi atau berbeda.'); } });
  };
  A['note-copy'] = (el) => { const v = S.reveal && S.reveal[el.dataset.id]; if (v && navigator.clipboard) navigator.clipboard.writeText(String(v.number)).then(() => toast('Nomor disalin.')); };
  A['share-note'] = (el) => { const n = byId('notes', el.dataset.id); if (!n || n.secret) return; wa('*' + n.title + '*\n' + n.number + (n.expiry ? '\nBerlaku sampai ' + fmtLong(n.expiry) : '') + (n.detail ? '\n' + n.detail : '') + '\n\nDari everyday.'); };
  A['note-save'] = async () => {
    const r = $('#sheet'); const n = Object.assign({}, S.formNote, { title: formVal(r, 'title'), category: formVal(r, 'category'), expiry: formVal(r, 'expiry'), remindMonths: num(formVal(r, 'remindMonths')), secret: !!formVal(r, 'secret') });
    const number = formVal(r, 'number'), detail = formVal(r, 'detail');
    if (!n.title) { toast('Isi judul dulu.'); return; }
    if (n.secret) { try { n.enc = await encrypt({ number: number, detail: detail }); n.number = ''; n.detail = ''; } catch (e) { toast('Notes belum bisa dikunci. Isi kata kunci di Pengaturan.'); return; } }
    else { n.enc = ''; n.number = number; n.detail = detail; }
    if (S.reveal) delete S.reveal[n.id];
    save('notes', n); closeSheet(); toast(n.title + ' tersimpan.');
  };
  A['note-del'] = () => confirmBox('Hapus notes ini?', berdua('Notes hilang dari HP kalian berdua.', 'Notes akan dihapus.'), 'Hapus', () => { removeRow('notes', S.formNote.id); closeSheet(); }, true);
  // planning
  A['fam-filter'] = (el) => { S.famFilter = el.dataset.v; render(); };
  A['share-fam'] = () => { const L = ['*Agenda keluarga*']; (S.famItems || []).slice(0, 15).forEach((x) => L.push('• ' + fmtMid(x.on) + ' · ' + (x.d ? dateLabel(x.d, x.on) : (x.a.start ? x.a.start.replace(':', '.') + ' ' : '') + x.a.title + (x.a.location ? ', ' + x.a.location : '')))); wa(L.join('\n') + '\n\nDari everyday.'); };
  A['trip-new'] = () => tripForm();
  A['trip-edit'] = (el) => { const tr = byId('trips', el.dataset.id); if (tr) tripForm(tr); };
  A['trip-tab'] = (el) => { S.tripTab = el.dataset.v; render(); };
  A['trip-save'] = () => {
    const r = $('#sheet'); const tr = Object.assign({}, S.formTrip, { name: formVal(r, 'name'), place: formVal(r, 'place'), from: formVal(r, 'from'), to: formVal(r, 'to'), who: pickVal(r, 'who'), stay: formVal(r, 'stay'), stayLink: formVal(r, 'stayLink'), note: formVal(r, 'note') });
    if (!tr.name || !tr.from) { toast('Isi nama perjalanan dan tanggal berangkatnya dulu.'); return; }
    if (!tr.to || tr.to < tr.from) tr.to = tr.from;
    if (daysBetween(tr.from, tr.to) > 59) { toast('Perjalanan paling lama 60 hari.'); return; }
    if (tr.stayLink && !safeLink(tr.stayLink)) { toast('Link penginapan harus diawali https://'); return; }
    const amount = num(formVal(r, 'amount')); const old = tripSpecial(tr);
    const sp = Object.assign({}, old || { id: uid('K') }, { name: tr.name, amount: amount, from: tr.from, to: tr.to, trip: tr.id });
    tr.special = sp.id;
    const isNew = !byId('trips', tr.id);
    save('specials', sp); save('trips', tr); closeSheet();
    if (isNew) { S.tripTab = 'Itinerary'; location.hash = '#trip/' + tr.id; }
    toast('Rencana ' + tr.name + ' tersimpan.');
  };
  A['trip-del'] = () => {
    const tr = S.formTrip;
    confirmBox('Hapus ' + tr.name + '?', 'Itinerary dan packing checklist ikut terhapus. Catatan pengeluarannya tetap ada di Keuangan.', 'Hapus', () => {
      list('itin').filter((x) => x.trip === tr.id).forEach((x) => removeRow('itin', x.id));
      list('pack').filter((x) => x.trip === tr.id).forEach((x) => removeRow('pack', x.id));
      if (tr.special) removeRow('specials', tr.special);
      removeRow('trips', tr.id); closeSheet(); location.hash = '#planning';
    }, true);
  };
  A['trip-share'] = (el) => { const tr = byId('trips', el.dataset.id); if (tr) wa(tripShareText(tr, S.tripTab || 'Itinerary')); };
  A['trip-tx'] = (el) => { const tr = byId('trips', el.dataset.id); if (!tr) return; const t = todayStr(); txForm(null, { special: tr.special, cat: 'Liburan', date: t, note: '' }); };
  A['itin-new'] = (el) => itinForm(null, el.dataset.trip, el.dataset.day);
  A['itin-open'] = (el) => { const x = byId('itin', el.dataset.id); if (x) itinForm(x); };
  A['itin-save'] = () => {
    const r = $('#sheet'); const x = Object.assign({}, S.formItin, { title: formVal(r, 'title'), kind: pickVal(r, 'kind') || 'Kegiatan', date: formVal(r, 'date'), time: formVal(r, 'time'), place: formVal(r, 'place'), link: formVal(r, 'link'), note: formVal(r, 'note') });
    if (!x.title) { toast('Isi rencananya dulu.'); return; }
    if (x.link && !safeLink(x.link)) { toast('Link harus diawali https://'); return; }
    save('itin', x); closeSheet(); toast('Rencana tersimpan.');
  };
  A['itin-del'] = () => { removeRow('itin', S.formItin.id); closeSheet(); };
  A['pack-template'] = (el) => {
    const tr = byId('trips', el.dataset.id); if (!tr) return; const kids = fam().kids; let n = 0;
    const add = (owner, item) => { save('pack', { id: uid('G') + n, trip: tr.id, owner: owner, item: item, done: false, createdAt: nowIso() + String(n).padStart(3, '0') }); n++; };
    tripPeople(tr).forEach((p) => { PACK_PERSON.forEach((i) => add(p, i)); if (kids.indexOf(p) >= 0) PACK_KID.forEach((i) => add(p, i)); });
    PACK_SHARED.forEach((i) => add(SHARED, i));
    toast(n + ' barang ditambahkan. Hapus yang tidak perlu.');
  };
  A['pack-new'] = (el) => packForm(null, el.dataset.trip, el.dataset.owner);
  A['pack-open'] = (el) => { const x = byId('pack', el.dataset.id); if (x) packForm(x); };
  A['pack-toggle'] = (el) => { const x = byId('pack', el.dataset.id); if (x) save('pack', Object.assign({}, x, { done: !x.done })); };
  A['pack-save'] = () => {
    const r = $('#sheet'); const owner = pickVal(r, 'owner') || SHARED; const f = S.formPack;
    if (f.id) { const item = formVal(r, 'item'); if (!item) { toast('Isi nama barangnya dulu.'); return; } save('pack', Object.assign({}, f, { item: item, owner: owner })); closeSheet(); return; }
    const items = formVal(r, 'item').split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 40);
    if (!items.length) { toast('Isi nama barangnya dulu.'); return; }
    items.forEach((item, i) => save('pack', { id: uid('G') + i, trip: f.trip, owner: owner, item: item, done: false, createdAt: nowIso() + String(i).padStart(3, '0') }));
    closeSheet(); toast(items.length + ' barang ditambahkan.');
  };
  A['pack-del'] = () => { removeRow('pack', S.formPack.id); closeSheet(); };
  A['pack-all'] = (el) => { list('pack').filter((x) => x.trip === el.dataset.id && !x.done).forEach((x) => save('pack', Object.assign({}, x, { done: true }))); };
  A['pack-reset'] = (el) => confirmBox('Kosongkan semua centang?', 'Daftar barangnya tetap ada, hanya tanda sudah dikemas yang dihapus. Cocok untuk perjalanan pulang.', 'Kosongkan', () => { list('pack').filter((x) => x.trip === el.dataset.id && x.done).forEach((x) => save('pack', Object.assign({}, x, { done: false }))); });
  A['maint-new'] = () => maintForm();
  A['maint-sample'] = (el) => maintForm(null, MAINT_SAMPLES[Number(el.dataset.v)]);
  A['maint-open'] = (el) => { const m = byId('maint', el.dataset.id); if (m) maintForm(m); };
  A['maint-save'] = () => {
    const r = $('#sheet'); const m = Object.assign({}, S.formMaint, { name: formVal(r, 'name'), cat: pickVal(r, 'cat') || 'Lainnya', every: num(formVal(r, 'every')) || 6, last: formVal(r, 'last'), next: formVal(r, 'next'), cost: num(formVal(r, 'cost')), vendor: formVal(r, 'vendor'), note: formVal(r, 'note') });
    if (!m.name) { toast('Isi nama perawatannya dulu.'); return; }
    if (!m.next) m.next = addMonthsDay(m.last || todayStr(), m.every);
    save('maint', m); closeSheet(); toast(m.name + ' diingatkan ' + fmtMid(m.next) + '.');
  };
  A['maint-del'] = () => confirmBox('Hapus perawatan ini?', 'Pengingatnya berhenti. Catatan biaya di Keuangan tetap ada.', 'Hapus', () => { removeRow('maint', S.formMaint.id); closeSheet(); }, true);
  A['maint-done'] = (el) => { const m = byId('maint', el.dataset.id); if (m) maintDoneForm(m); };
  A['maint-done-save'] = () => {
    const r = $('#sheet'); const m = S.formMaint; const d = formVal(r, 'date') || todayStr(); const amount = num(formVal(r, 'amount'));
    if (formVal(r, 'record') && amount) save('tx', { id: uid('T'), amount: amount, cat: m.cat === 'Mobil' ? 'Perawatan mobil' : 'Rumah', who: pickVal(r, 'who') || S.cfg.user, wallet: DW(), date: d, note: m.name, special: '', source: 'Perawatan rumah', maint: m.id });
    const nx = addMonthsDay(d, m.every || 6);
    save('maint', Object.assign({}, m, { last: d, next: nx, cost: amount || m.cost })); closeSheet();
    toast(m.name + ' selesai. Berikutnya ' + fmtMid(nx) + '.');
  };
  // living well
  A['liv-tab'] = (el) => { S.livTab = el.dataset.v; render(); };
  A['liv-go'] = (el) => { S.livTab = el.dataset.v; location.hash = '#living'; render(); };
  A['plan-week'] = (el) => { S.planWeek = addDays(S.planWeek || mondayOf(todayStr()), Number(el.dataset.v)); render(); };
  A['plan-new'] = (el) => planForm(null, el && el.dataset.day || (S.planWeek && S.planWeek > todayStr() ? S.planWeek : todayStr()), el && el.dataset.slot);
  A['plan-open'] = (el) => { const x = byId('plan', el.dataset.id); if (x) planForm(x); };
  A['plan-save'] = () => {
    const r = $('#sheet'); const x = Object.assign({}, S.formPlan, { menu: formVal(r, 'menu'), slot: pickVal(r, 'slot') || 'Makan malam', date: formVal(r, 'date'), bahan: formVal(r, 'bahan'), note: formVal(r, 'note') });
    if (!x.menu) { toast('Isi menunya dulu.'); return; }
    save('plan', x); S.planWeek = mondayOf(x.date); closeSheet(); toast('Menu ' + x.menu + ' tersimpan.');
  };
  A['plan-food'] = (el) => {
    const r = $('#sheet'); const f = FOODS.find((x) => x.id === el.dataset.id); if (!f) return;
    $('[name="menu"]', r).value = f.name; $('#plan-food-list', r).innerHTML = '';
    S.formPlan.foodId = f.id; S.formPlan.kcal = Math.round(f.k100 * f.opts[0].g / 100);
    $('#plan-food-hint', r).textContent = 'Dari daftar makanan, kira-kira ' + S.formPlan.kcal.toLocaleString('id-ID') + ' kalori per porsi';
  };
  A['plan-del'] = () => { removeRow('plan', S.formPlan.id); closeSheet(); };
  A['plan-eat'] = () => {
    const x = S.formPlan; closeSheet(); mealForm(null, x.date <= todayStr() ? x.date : todayStr());
    const r = $('#sheet'); $$('[data-pick="slot"] button', r).forEach((b) => b.classList.toggle('on', b.dataset.v === x.slot));
    const pf = x.foodId && FOODS.find((f) => f.id === x.foodId);
    if (pf) { S.mealPick = pf; S.mealOpt = 0; const q0 = $('[name="q"]', r); if (q0) q0.value = pf.name; $('#food-list', r).innerHTML = ''; paintPick(r); toast(pf.name + ' sudah terpilih. Periksa porsinya, lalu simpan.'); return; }
    const q = $('[name="q"]', r); if (q) { q.value = x.menu.split(/ dan |,/)[0].trim(); q.dispatchEvent(new Event('input', { bubbles: true })); }
    const cn = $('[name="cname"]', r); if (cn) cn.value = x.menu;
    toast('Pilih makanan yang paling cocok, atau isi kalorinya sendiri.');
  };
  A['plan-copy'] = () => {
    const mon = S.planWeek || mondayOf(todayStr()); let n = 0;
    list('plan').filter((x) => x.date >= addDays(mon, -7) && x.date < mon).forEach((x, i) => {
      const d = addDays(x.date, 7); if (planOf(d, x.slot).some((y) => y.menu === x.menu)) return;
      save('plan', { id: uid('W') + i, date: d, slot: x.slot, menu: x.menu, bahan: x.bahan || '', note: x.note || '' }); n++;
    });
    toast(n ? n + ' menu disalin dari minggu sebelumnya.' : 'Tidak ada menu baru untuk disalin.');
  };
  A['plan-to-grocery'] = () => {
    const mon = S.planWeek || mondayOf(todayStr()); const names = [];
    list('plan').filter((x) => x.date >= mon && x.date <= addDays(mon, 6)).forEach((x) => String(x.bahan || '').split(/[,\n]/).forEach((b) => { b = b.trim(); if (b && !names.some((n) => n.toLowerCase() === b.toLowerCase())) names.push(b); }));
    if (!names.length) { toast('Belum ada bahan di menu ' + weekLabel(mon) + '.'); return; }
    const n = addGroceries(names.slice(0, 80)); S.livTab = 'Belanja'; render();
    toast(n ? n + ' bahan masuk ke daftar belanja.' : 'Semua bahan sudah ada di daftar belanja.');
  };
  A['share-plan'] = () => wa(planText(S.planWeek || mondayOf(todayStr())));
  A['grocery-new'] = () => groceryForm();
  A['grocery-open'] = (el) => { const x = byId('grocery', el.dataset.id); if (x) groceryForm(x); };
  A['grocery-toggle'] = (el) => { const x = byId('grocery', el.dataset.id); if (x) save('grocery', Object.assign({}, x, { done: !x.done })); };
  A['grocery-save'] = () => {
    const r = $('#sheet'); const f = S.formGroc; const cat = formVal(r, 'cat'); const qty = formVal(r, 'qty');
    if (f.id) { const item = formVal(r, 'item'); if (!item) { toast('Isi nama barangnya dulu.'); return; } save('grocery', Object.assign({}, f, { item: item, qty: qty, cat: cat || grocGuess(item) })); closeSheet(); return; }
    const names = formVal(r, 'item').split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 60);
    if (!names.length) { toast('Isi nama barangnya dulu.'); return; }
    const n = addGroceries(names, qty, cat); closeSheet(); toast(n ? n + ' barang masuk ke daftar belanja.' : 'Barangnya sudah ada di daftar.');
  };
  A['grocery-del'] = () => { removeRow('grocery', S.formGroc.id); closeSheet(); };
  A['grocery-checkout'] = checkoutForm;
  A['grocery-checkout-save'] = () => {
    const r = $('#sheet'); const amount = num(formVal(r, 'amount')); const d = formVal(r, 'date') || todayStr(); const its = list('grocery').filter((x) => !x.bought && x.done);
    if (amount) save('tx', { id: uid('T'), amount: amount, cat: 'Dapur', who: pickVal(r, 'who') || S.cfg.user, wallet: formVal(r, 'wallet'), date: d, note: 'Belanja' + (formVal(r, 'store') ? ' di ' + formVal(r, 'store') : ' dapur'), special: '', source: 'Belanja', items: its.map((x) => x.item).join(', ').slice(0, 900) });
    its.forEach((x) => save('grocery', Object.assign({}, x, { bought: d })));
    closeSheet(); toast(amount ? 'Belanja ' + rupiah(amount) + ' tercatat di Keuangan.' : its.length + ' barang dipindah ke riwayat.');
  };
  A['share-grocery'] = () => {
    const its = list('grocery').filter((x) => !x.bought && !x.done); const L = ['*Daftar belanja*'];
    GROC_CATS.forEach((g) => { const a = its.filter((x) => (x.cat || 'Lainnya') === g[0]); if (!a.length) return; L.push('', '*' + g[0] + '*'); a.forEach((x) => L.push('• ' + x.item + (x.qty ? ', ' + x.qty : ''))); });
    if (L.length === 1) L.push('Semua barang sudah dibeli.');
    wa(L.join('\n') + '\n\nDari everyday.');
  };
  A['ex-new'] = () => exForm();
  A['ex-open'] = (el) => { const x = byId('exercise', el.dataset.id); if (x) exForm(x); };
  A['ex-min'] = (el) => { const i = $('#sheet [name="minutes"]'); if (i) i.value = el.dataset.v; };
  A['ex-save'] = () => {
    const r = $('#sheet'); const f = S.formEx; const base = { kind: pickVal(r, 'kind') || 'Lainnya', minutes: num(formVal(r, 'minutes')), date: formVal(r, 'date') || todayStr(), note: formVal(r, 'note') };
    if (!base.minutes || base.minutes > 1440) { toast('Isi durasinya dalam menit.'); return; }
    if (f.id) save('exercise', Object.assign({}, f, base));
    else { const ws = pickVal(r, 'who'); (ws.length ? ws : [S.cfg.user]).forEach((w, i) => save('exercise', Object.assign({ id: uid('E') + i, who: w }, base))); }
    closeSheet(); toast(base.kind + ' ' + base.minutes + ' menit tercatat.');
  };
  A['ex-del'] = () => { removeRow('exercise', S.formEx.id); closeSheet(); };
  A['ex-target'] = () => {
    const body = '<div class="f2">' + field(fam().A, inp('exA', exTarget(fam().A), 'text', '150', ' inputmode="numeric"')) + (duo() ? field(fam().B, inp('exB', exTarget(fam().B), 'text', '150', ' inputmode="numeric"')) : '') + '</div><div class="muted">Menit olahraga per minggu.</div><button class="btn" data-act="ex-target-save">Simpan</button>';
    openSheet('Target olahraga mingguan', body);
  };
  A['ex-target-save'] = () => { const r = $('#sheet'); const t2 = {}; t2[fam().A] = num(formVal(r, 'exA')) || 150; if (duo()) t2[fam().B] = num(formVal(r, 'exB')) || 150; save('settings', { id: 'exercise', targets: t2 }); closeSheet(); toast('Target olahraga tersimpan.'); };
  A['share-ex'] = () => { const mon = mondayOf(todayStr()); const L = ['*Olahraga ' + weekLabel(mon) + '*']; adults().concat(fam().kids).forEach((w) => { const m = exWeek(w, mon); if (m || role(w) !== 'K') L.push('• ' + w + ': ' + m + ' menit' + (role(w) !== 'K' ? ' dari target ' + exTarget(w) : '')); }); wa(L.join('\n') + '\n\nDari everyday.'); };
  A['habit-new'] = () => habitForm();
  A['habit-sample'] = (el) => habitForm(null, el.dataset.v);
  A['habit-open'] = (el) => { const x = byId('habits', el.dataset.id); if (x) habitForm(x); };
  A['habit-save'] = () => { const r = $('#sheet'); const hb = Object.assign({}, S.formHabit, { name: formVal(r, 'name'), who: pickVal(r, 'who') }); if (!hb.name) { toast('Isi kebiasaannya dulu.'); return; } if (!hb.who.length) hb.who = [S.cfg.user]; save('habits', hb); closeSheet(); toast(hb.name + ' ditambahkan.'); };
  A['habit-del'] = () => confirmBox('Hapus kebiasaan ini?', 'Riwayat centangnya juga tidak ditampilkan lagi.', 'Hapus', () => { removeRow('habits', S.formHabit.id); closeSheet(); }, true);
  A['habit-toggle'] = (el) => { const hb = byId('habits', el.dataset.id); if (!hb) return; const w = el.dataset.w; const d = todayStr(); const id = logId(hb.id, d, w); const l = byId('habitlog', id); save('habitlog', { id: id, habit: hb.id, date: d, who: w, done: !(l && !l.deleted && l.done) }); };
  // creating our story
  A['insight-all'] = () => openSheet('Smart assistant', insights().map(insightRow).join('') + '<div class="muted">Dihitung otomatis di HP ini dari data kita. Bukan pengganti saran ahli keuangan atau kesehatan.</div>');
  A['goal-new'] = () => goalForm();
  A['goal-sample'] = (el) => { const s = (S.goalSamples || [])[Number(el.dataset.v)]; if (s) goalForm(null, s); };
  A['goal-open'] = (el) => { const g = byId('goals', el.dataset.id); if (g) goalForm(g); };
  A['goal-save'] = () => {
    const r = $('#sheet'); const g = Object.assign({}, S.formGoal, { name: formVal(r, 'name'), kind: pickVal(r, 'kind') || 'Tabungan keluarga', owner: pickVal(r, 'owner') || 'Keluarga', target: num(formVal(r, 'target')), due: formVal(r, 'due'), note: formVal(r, 'note') });
    if (!g.name) { toast('Isi nama targetnya dulu.'); return; }
    save('goals', g); closeSheet(); toast(g.name + ' tersimpan.');
  };
  A['goal-del'] = () => confirmBox('Hapus ' + S.formGoal.name + '?', 'Riwayat tabungannya ikut terhapus.', 'Hapus', () => { list('saves').filter((s) => s.goal === S.formGoal.id).forEach((s) => removeRow('saves', s.id)); removeRow('goals', S.formGoal.id); closeSheet(); }, true);
  A['save-new'] = (el) => saveForm(null, el.dataset.v);
  A['save-open'] = (el) => { const s = byId('saves', el.dataset.id); if (s) saveForm(s); };
  A['save-save'] = (el) => {
    const r = $('#sheet'); const a = num(formVal(r, 'amount')); if (!a) { toast('Isi jumlahnya dulu.'); return; }
    const s = Object.assign({}, S.formSave, { amount: el.dataset.v === 'out' ? -Math.abs(a) : Math.abs(a), who: pickVal(r, 'who') || S.cfg.user, date: formVal(r, 'date') || todayStr(), note: formVal(r, 'note') });
    save('saves', s); const g = byId('goals', s.goal); toast((s.amount < 0 ? 'Diambil ' : 'Ditabung ') + rupiah(Math.abs(s.amount)) + '.'); if (g) goalForm(g); else closeSheet();
  };
  A['save-del'] = () => { removeRow('saves', S.formSave.id); const g = byId('goals', S.formSave.goal); if (g) goalForm(g); else closeSheet(); };
  A['memory-new'] = () => memoryForm();
  A['memory-open'] = (el) => { const x = byId('memories', el.dataset.id); if (x) memoryView(x); };
  A['memory-edit'] = (el) => { const x = byId('memories', el.dataset.id); if (x) memoryForm(x); };
  A['mem-photo-del'] = (el) => { S.formMemory.photos.splice(Number(el.dataset.v), 1); paintMemPhotos($('#sheet')); };
  A['memory-save'] = () => {
    if (S.uploading) { toast('Tunggu foto selesai disimpan.'); return; }
    const r = $('#sheet'); const x = Object.assign({}, S.formMemory, { title: formVal(r, 'title'), date: formVal(r, 'date') || todayStr(), place: formVal(r, 'place'), who: pickVal(r, 'who'), story: formVal(r, 'story'), photos: S.formMemory.photos.filter(isPhotoId).slice(0, 6) });
    if (!x.title) { toast('Isi judul momennya dulu.'); return; }
    save('memories', x); closeSheet(); toast('Memories ' + x.title + ' tersimpan.');
  };
  A['memory-del'] = () => confirmBox('Hapus memories ini?', berdua('Ceritanya hilang dari HP berdua.', 'Ceritanya akan dihapus.') + ' Fotonya tetap ada di folder Drive bersama.', 'Hapus', () => { removeRow('memories', S.formMemory.id); closeSheet(); }, true);
  A['memory-share'] = (el) => { const x = (el.dataset.id && byId('memories', el.dataset.id)) || S.formMemory; if (!x) return; wa('*' + (formVal($('#sheet'), 'title') || x.title) + '*\n' + fmtLong(x.date) + (x.place ? ' · ' + x.place : '') + (x.story ? '\n\n' + x.story : '') + '\n\nDari everyday.'); };
  A['journal-open'] = () => askPin('Masukkan PIN untuk membuka jurnal pribadi', async (pin) => {
    S.lastPin = pin;
    try { S.jKey = await jUnlock(pin); S.journal = await jRead(); render(); }
    catch (e) { S.jKey = null; journalOldPin(); }
  });
  function journalOldPin() {
    openSheet('Jurnal terkunci dengan PIN lama', '<div class="notice indigo">PIN di HP ini pernah diganti lewat kode rumah, jadi jurnal masih terkunci dengan PIN yang lama.</div>' + field('PIN lama', '<input class="in" name="oldpin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') + '<button class="btn" data-act="journal-oldpin">Buka jurnal</button><button class="btn danger" data-act="journal-reset">Mulai jurnal baru dan hapus isi lama</button>');
  }
  A['journal-oldpin'] = async () => {
    const old = formVal($('#sheet'), 'oldpin'); const pin = S.lastPin;
    if (!pin || !(await jRewrap(old, pin))) { toast('PIN lama tidak cocok.'); return; }
    try { S.jKey = await jUnlock(pin); S.journal = await jRead(); closeSheet(); render(); toast('Jurnal terbuka dan sekarang memakai PIN baru.'); } catch (e) { toast('Jurnal belum bisa dibuka.'); }
  };
  A['journal-reset'] = () => confirmBox('Hapus isi jurnal lama?', 'Semua tulisan di jurnal pribadi HP ini hilang dan tidak bisa dikembalikan.', 'Hapus', async () => { store.del('jvault'); store.del('journal'); closeSheet(); try { S.jKey = await jUnlock(S.lastPin); S.journal = []; await jWrite(); render(); } catch (e) { toast('Buka jurnal lagi dengan PIN.'); } }, true);
  A['journal-lock'] = () => { jLock(); render(); };
  A['journal-new'] = () => { if (S.jKey) journalForm(); };
  A['journal-entry'] = (el) => { const x = (S.journal || []).find((j) => j.id === el.dataset.id); if (x) journalForm(x); };
  A['journal-save'] = async () => {
    if (!S.jKey) { closeSheet(); return; } const r = $('#sheet');
    const x = Object.assign({}, S.formJournal, { date: formVal(r, 'date') || todayStr(), title: formVal(r, 'title'), mood: pickVal(r, 'mood'), text: formVal(r, 'text'), at: nowIso() });
    if (!x.text && !x.title) { toast('Tulis sesuatu dulu.'); return; }
    S.journal = (S.journal || []).filter((j) => j.id !== x.id).concat([x]); await jWrite(); closeSheet(); render(); toast('Jurnal tersimpan di HP ini.');
  };
  A['journal-del'] = () => confirmBox('Hapus tulisan ini?', 'Tulisan jurnal tidak bisa dikembalikan.', 'Hapus', async () => { S.journal = (S.journal || []).filter((j) => j.id !== S.formJournal.id); await jWrite(); closeSheet(); render(); }, true);
  A['rev-year'] = (el) => { S.revYear = el.dataset.v; render(); };
  A['share-review'] = (el) => wa(reviewText(el.dataset.v, reviewData(el.dataset.v)));
  // beranda baru dan tagihan
  A['bill-check'] = (el) => { const b = byId('bills', el.dataset.id); if (!b) return; if (b.paidMonth === ym(todayStr())) unpayBill(b); else A['bill-pay'](el); };
  A['share-bills'] = () => { const m = ym(todayStr()); const L = ['*Tagihan yang belum lunas*']; list('bills').filter((b) => b.paidMonth !== m).sort((a, b2) => billDue(a).localeCompare(billDue(b2))).forEach((b) => L.push('• ' + b.name + ', ' + rupiah(b.amount) + ', jatuh tempo ' + fmtMid(billDue(b)) + (b.payVia ? ', lewat ' + b.payVia : ''))); wa(L.join('\n') + '\n\nDari everyday.'); };
  A['bill-share'] = () => { const r = $('#sheet'); wa(billText(Object.assign({}, S.formBill, billFromForm(r)))); };
  A['bill-num-toggle'] = () => { const el = $('#sheet [name="payNumber"]'); if (!el) return; const hidden = el.dataset.masked === '1'; el.dataset.masked = hidden ? '0' : '1'; el.style.webkitTextSecurity = hidden ? 'none' : 'disc'; const b = $('#sheet [data-act="bill-num-toggle"]'); if (b) b.textContent = hidden ? 'Samarkan' : 'Lihat nomor'; };
  A['bill-num-copy'] = () => { const el = $('#sheet [name="payNumber"]'); if (el && el.value && navigator.clipboard) navigator.clipboard.writeText(el.value).then(() => toast('Nomor disalin.')); };
  A['faq'] = () => openSheet('Keamanan dan data', faqBody());
  A['token-save'] = async () => {
    const r = $('#sheet'); const tk = formVal(r, 'newtoken'); if (tk.length < 10) { toast('Kode rumah minimal 10 huruf dan angka.'); return; }
    const old = S.cfg.token; S.cfg.token = tk;
    try { await api('ping'); store.set('cfg', S.cfg); S.syncErr = ''; toast('Kode rumah diterima Sheet.'); closeSheet(); sync(true); }
    catch (e) { S.cfg.token = old; toast(e.code === 'BAD_CODE' ? 'Kode rumah masih ditolak. Samakan dengan KODE_RUMAH di Code.gs.' : e.code === 'LOCKED' ? 'Terlalu banyak kode salah. Coba lagi 1 jam lagi.' : e.message); }
  };
  // jurnal makan
  A['meal-day'] = (el) => { S.mealDay = addDays(S.mealDay || todayStr(), Number(el.dataset.v)); if (S.mealDay > todayStr()) S.mealDay = todayStr(); render(); };
  A['meal-new'] = (el) => mealForm(null, el && el.dataset.day);
  A['meal-open'] = (el) => { const m = byId('meals', el.dataset.id); if (m) mealForm(m); };
  A['food-pick'] = (el) => { const r = $('#sheet'); S.mealPick = FOODS.find((f) => f.id === el.dataset.id); S.mealOpt = 0; $('[name="q"]', r).value = S.mealPick.name; $('#food-list', r).innerHTML = ''; paintPick(r); };
  A.qty = (el) => { const r = $('#sheet'); let q = (Number(S.formMeal.qty) || 1) + Number(el.dataset.v); q = Math.max(0.5, Math.min(10, q)); S.formMeal.qty = q; $('#qty', r).textContent = String(q).replace('.', ','); paintPick(r); };
  A['meal-save'] = () => {
    const r = $('#sheet'); const p = S.mealPick; const cname = formVal(r, 'cname');
    if (!p && !cname) { toast('Pilih makanan dari daftar, atau isi nama makanannya.'); return; }
    const qty = Number(S.formMeal.qty) || 1; const g = mealGrams(r);
    if (p && !g) { toast('Isi beratnya dalam gram dulu.'); return; }
    const opt = p ? (S.mealOpt === -1 ? { label: g + ' gram' } : p.opts[S.mealOpt] || p.opts[0]) : null;
    const k = (x) => Math.round(x * g / 100 * qty * 10) / 10;
    const base = { date: formVal(r, 'date') || todayStr(), slot: pickVal(r, 'slot') || slotNow(), qty: qty, foodId: p ? p.id : '', name: p ? p.name : cname, portion: p ? opt.label : '', grams: g || '', kcal: mealKcal(r),
      protein: p ? k(p.p100) : '', carbs: p ? k(p.c100) : '', fat: p ? k(p.f100) : '' };
    if (S.formMeal.id) save('meals', Object.assign({}, S.formMeal, base));
    else { const bx = $('[name="both"]', r); const ws = [S.cfg.user].concat(bx && bx.checked && duo() ? [S.cfg.user === fam().A ? fam().B : fam().A] : []); ws.forEach((w) => save('meals', Object.assign({ id: uid('M'), who: w }, base))); }
    S.mealDay = base.date; closeSheet(); toast(base.name + ' tercatat, ' + base.kcal.toLocaleString('id-ID') + ' kalori.');
  };
  A['meal-del'] = () => { removeRow('meals', S.formMeal.id); closeSheet(); };
  A['share-meals'] = (el) => {
    const day = el.dataset.day; const L = ['*Jurnal makan ' + fmtLong(day) + '*'];
    adults().forEach((w) => { const ms = mealsOf(w, day); if (!ms.length) return; L.push('', w + ': ' + kcalOf(w, day).toLocaleString('id-ID') + ' kalori'); SLOTS.forEach((sl) => { const x = ms.filter((m) => m.slot === sl); if (x.length) L.push('• ' + sl + ': ' + x.map((m) => m.name).join(', ')); }); });
    wa(L.join('\n') + '\n\nDari everyday.');
  };
  // pengaturan
  A['budget-save'] = () => {
    const r = $('#sheet'); save('settings', { id: 'budget', amount: num(formVal(r, 'budget')) });
    const lim = {}; $$('[data-lim]', r).forEach((el) => { const n = num(el.value); if (n) lim[el.dataset.lim] = n; });
    save('settings', { id: 'limits', limits: lim }); toast('Anggaran tersimpan.');
  };
  A['partner-save'] = () => {
    const f = fam(); const b = formVal($('#sheet'), 'partner').trim();
    if (!b) { toast('Isi nama pasangan dulu.'); return; }
    if (b === f.A || f.kids.indexOf(b) >= 0 || b === 'Berdua') { toast('Pakai nama yang berbeda dari nama yang sudah ada.'); return; }
    const r0 = setting('family', { id: 'family' }); save('settings', Object.assign({}, r0, { id: 'family', A: f.A, B: b, kids: f.kids })); closeSheet(); toast(b + ' ditambahkan sebagai pasangan.');
  };
  A['kids-save'] = () => { const f = fam(); save('settings', { id: 'family', A: f.A, B: f.B, kids: formVal($('#sheet'), 'kids').split(',').map((x) => x.trim()).filter(Boolean) }); toast('Nama anak tersimpan.'); };
  A['kcal-save'] = () => { const r = $('#sheet'); const t2 = {}; t2[fam().A] = num(formVal(r, 'kcal_A')) || 1800; if (duo()) t2[fam().B] = num(formVal(r, 'kcal_B')) || 2200; save('settings', { id: 'kcal', targets: t2 }); toast('Target kalori tersimpan.'); };
  A['pass-save'] = async () => {
    const p = formVal($('#sheet'), 'pass'); if (p.length < 8) { toast('Kata kunci minimal 8 huruf.'); return; }
    try { store.set('key', await deriveKey(p)); toast('Kata kunci tersimpan di HP ini.'); settingsSheet(); } catch (e) { toast('HP ini belum mendukung penguncian. Buka lewat alamat https.'); }
  };
  A['pin-change'] = () => { askPin('Masukkan PIN lama dulu', (old) => { S.jOldPin = old; closeSheet(); setPinFlow(true); }); };
  A['toggle-hidepin'] = () => { if (store.get('hidePin', true)) { askPin('Masukkan PIN untuk mematikan ini', () => { store.set('hidePin', false); settingsSheet(); }); } else { store.set('hidePin', true); settingsSheet(); } };
  A['lock-now'] = () => { closeSheet(); lock(); };
  A.backup = () => confirmBox('Unduh cadangan?', 'File cadangan berisi semua catatan kalian, kecuali isi notes rahasia yang tetap teracak. Simpan di tempat yang aman dan jangan dikirim ke orang lain.', 'Unduh', () => A.backupGo());
  A.backupGo = () => { const blob = new Blob([JSON.stringify({ app: 'everyday.', version: VERSION, at: nowIso(), data: S.data }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'everyday-cadangan-' + todayStr() + '.json'; document.body.appendChild(a); a.click(); a.remove(); };
  A.disconnect = () => askPin('Masukkan PIN untuk keluar', () => A.disconnectGo());
  A.disconnectGo = () => confirmBox('Keluar dari HP ini?', S.cfg.mode === 'sheet' ? 'Data di Sheet bersama tetap aman. Untuk masuk lagi, siapkan URL aplikasi web dan kode rumah.' : 'Mode HP saja: semua data di HP ini ikut terhapus. Unduh cadangan dulu kalau perlu.', 'Keluar', () => { ['cfg', 'data', 'queue', 'lastSync', 'key', 'lock', 'hide'].forEach(store.del); location.reload(); }, true);

  document.addEventListener('click', (e) => {
    const pk = e.target.closest('[data-pick] > button');
    if (pk) { const p = pk.parentElement; if (p.dataset.multi) pk.classList.toggle('on'); else { const was = pk.classList.contains('on'); $$('button', p).forEach((b) => b.classList.remove('on')); if (!(was && p.dataset.pick === 'dress')) pk.classList.add('on'); } return; }
    if (e.target.classList && e.target.classList.contains('backdrop')) { if (e.target.parentElement.id === 'sheet-wrap') closeSheet(); else $('#dialog-wrap').hidden = true; return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
  });
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

  /* ============ 13. MASUK: SAMBUNGKAN, PILIH ORANG, PIN ============ */
  const gate = () => $('#gate');
  function showGate(html) { $('#boot').hidden = true; $('#app').hidden = true; gate().hidden = false; gate().innerHTML = '<div class="gate-logo"><img src="icon-192.png" alt="Logo everyday"><b>everyday<i>.</i></b><small>Our Life, Our Plans, Our Journey.<br>Personal &amp; Family Life Management</small></div>' + html; }
  function connectScreen(err) {
    showGate('<div class="card glass">' + h2('Sambungkan ke Sheet bersama', 'data-bersama') +
      '<div class="muted">Pakai URL aplikasi web dari Apps Script dan kode rumah kalian sendiri. Kalau berdua, HP pasangan memakai URL dan kode rumah yang sama.</div>' +
      field('URL aplikasi web', '<input class="in" id="g-api" type="url" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="off">') +
      field('Kode rumah', '<input class="in" id="g-token" type="password" placeholder="Kode di Code.gs" autocomplete="off">') +
      (err ? '<div class="notice">' + esc(err) + '</div>' : '') + '<button class="btn" id="g-connect">Sambungkan</button></div>' +
      '<button class="btn ghost" id="g-local">Coba dulu di HP ini saja</button><div class="muted" style="text-align:center">Mode HP saja menyimpan data di HP ini saja, tanpa Google Sheet.</div><button class="linkbtn" data-act="faq">Di mana data disimpan? Baca tanya jawab keamanan</button>');
    $('#g-connect').onclick = async () => {
      const apiUrl = $('#g-api').value.trim(), token = $('#g-token').value.trim();
      if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(apiUrl)) { connectScreen('URL harus diawali https://script.google.com/'); return; }
      $('#g-connect').innerHTML = '<span class="spin"></span>';
      S.cfg = { mode: 'sheet', api: apiUrl, token: token };
      try { await api('ping'); store.set('cfg', S.cfg); await afterConnect(); } catch (e) { S.cfg = null; connectScreen(e.code === 'BAD_CODE' ? 'Kode rumah salah.' : e.code === 'NO_CODE' ? 'Kode rumah di Code.gs belum diganti.' : e.message); }
    };
    $('#g-local').onclick = () => { S.cfg = { mode: 'local' }; afterConnect(); };
  }
  async function afterConnect() {
    if (S.cfg.mode === 'sheet') { showGate('<div class="card glass" style="text-align:center"><span class="spin"></span><div class="muted">Mengambil data dari Sheet bersama</div></div>'); await sync(); }
    const has = (S.data.settings || []).some((x) => x.id === 'family' && !x.deleted);
    if (has) whoScreen(); else familyScreen();
  }
  function familyScreen() {
    showGate('<div class="card glass">' + h2('Kenalan dulu', 'profil') + '<div class="muted">Nama ini hanya tersimpan di HP dan Sheet bersama kalian, tidak di kode aplikasi.</div>' +
      field('Nama kamu', '<input class="in" id="g-a" autocomplete="off" placeholder="Nama panggilan">') +
      field('Nama pasangan, opsional', '<input class="in" id="g-b" autocomplete="off" placeholder="Kosongkan kalau memakai sendiri">') +
      field('Nama anak, opsional', '<input class="in" id="g-k" autocomplete="off" placeholder="Pisahkan dengan koma">') +
      '<div class="muted">Warna pink untuk kamu, biru untuk pasangan. Kalau berdua, pasanganmu nanti tinggal memilih namanya sendiri saat menyambungkan di HP-nya. Nama pasangan juga bisa ditambah nanti di Pengaturan.</div><button class="btn" id="g-fam">Lanjut</button></div>');
    $('#g-fam').onclick = () => {
      const A2 = $('#g-a').value.trim(), B2 = $('#g-b').value.trim();
      if (!A2) { toast('Isi nama kamu dulu.'); return; }
      if (B2 && (A2 === B2 || B2 === 'Berdua')) { toast('Nama pasangan harus berbeda dari namamu.'); return; }
      const kids = $('#g-k').value.split(',').map((x) => x.trim()).filter(Boolean);
      save('settings', { id: 'family', A: A2, B: B2, kids: kids });
      S.cfg.user = A2; setPinFlow(false);
    };
  }
  function whoScreen() {
    const f = fam();
    if (!f.B) { S.cfg.user = f.A; setPinFlow(false); return; }
    showGate('<div class="card glass">' + h2('Siapa yang memakai HP ini?', 'profil') + '<div class="grid2">' +
      [f.A, f.B].map((u) => '<button class="aspect glass" data-u="' + esc(u) + '"><span class="av ' + (role(u) === 'B' ? 'F' : 'P') + '" style="width:56px;height:56px;font-size:22px">' + esc(u.charAt(0)) + '</span><b>' + esc(u) + '</b></button>').join('') + '</div></div>');
    $$('[data-u]', gate()).forEach((b) => { b.onclick = () => { S.cfg.user = b.dataset.u; setPinFlow(false); }; });
  }
  let padKeys = null;
  function pinPad(title, sub, onDone, extra) {
    let v = '', busy = false;
    showGate('<div class="card glass" style="text-align:center"><h2 style="margin:0;font-size:19px">' + esc(title) + '</h2><div class="muted" id="pin-sub">' + esc(sub || '') + '</div><div class="pin-dots">' + '<i></i>'.repeat(PIN_LEN) + '</div><div class="pad">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => k === '' ? '<span></span>' : '<button type="button" class="glass" data-k="' + k + '" aria-label="' + (k === '⌫' ? 'Hapus' : k) + '">' + k + '</button>').join('') + '</div></div>' + (extra || ''));
    const paint = () => $$('.pin-dots i', gate()).forEach((d, i) => d.classList.toggle('on', i < v.length));
    const press = (k) => {
      if (busy) return;
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
      if (k === '⌫') v = v.slice(0, -1); else if (v.length < PIN_LEN) v += k;
      paint();
      if (v.length === PIN_LEN) {
        busy = true; const val = v; const sub2 = $('#pin-sub'); const old = sub2 ? sub2.innerHTML : '';
        if (sub2) sub2.innerHTML = '<span class="spin" style="width:14px;height:14px;border-width:2px;vertical-align:middle"></span> Memeriksa PIN';
        setTimeout(async () => {
          try { await onDone(val); } finally {
            if (sub2 && sub2.isConnected) { busy = false; v = ''; paint(); sub2.innerHTML = old; }
          }
        }, 60);
      }
    };
    // pointerdown merespons seketika di HP (tanpa jeda dobel ketuk), click untuk cadangan
    $$('[data-k]', gate()).forEach((b) => {
      let fired = false;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); fired = true; b.classList.add('down'); press(b.dataset.k); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => b.addEventListener(t, () => b.classList.remove('down')));
      b.addEventListener('click', (e) => { e.preventDefault(); if (fired) { fired = false; return; } press(b.dataset.k); });
    });
    if (padKeys) document.removeEventListener('keydown', padKeys);
    padKeys = (e) => { if (gate().hidden || !$('.pad', gate())) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); };
    document.addEventListener('keydown', padKeys);
  }
  function setPinFlow(changing) {
    pinPad(changing ? 'PIN baru' : 'Buat PIN ' + S.cfg.user, '6 angka untuk membuka everyday. di HP ini. Hindari tanggal lahir dan angka berurutan.', (p1) => {
      if (weakPin(p1)) { toast('PIN ini terlalu mudah ditebak. Pilih 6 angka lain.'); setPinFlow(changing); return; }
      pinPad('Ulangi PIN', '', async (p2) => {
        if (p1 !== p2) { toast('PIN tidak sama, ulangi.'); setPinFlow(changing); return; }
        await pinMake(p1); store.set('cfg', S.cfg);
        if (S.jOldPin) { await jRewrap(S.jOldPin, p1); S.jOldPin = null; }
        pinPass(); enterApp(); if (changing) toast('PIN sudah diganti.');
      });
    });
  }
  function lock() { jLock(); S.lastPin = null; S.unlocked = false; $('#nav').hidden = true; if ($('#fab')) $('#fab').hidden = true; closeSheet(); unlockScreen(); }
  function unlockScreen() {
    const w0 = lockWait();
    pinPad('Halo, ' + S.cfg.user, w0 ? 'Terlalu banyak salah. Coba lagi dalam ' + waitText(w0) + '.' : 'Masukkan PIN', async (p) => {
      const w = lockWait(); if (w) { toast('Coba lagi dalam ' + waitText(w) + '.'); return; }
      if (await pinOk(p)) { pinPass(); enterApp(); return; }
      const f = pinFail();
      if (S.cfg.mode === 'sheet' && f >= 10) { toast('PIN salah 10 kali. Buat PIN baru dengan kode rumah.'); forgotPin(); return; }
      toast(f >= 5 ? 'PIN salah ' + f + ' kali. Tunggu ' + waitText(lockWait()) + '.' : 'PIN salah.');
      if (f >= 5) unlockScreen();
    }, '<button class="linkbtn" id="g-forgot" style="align-self:center">Lupa PIN</button>');
    $('#g-forgot').onclick = forgotPin;
  }
  function forgotPin() {
    if (S.cfg.mode !== 'sheet') { confirmBox('Lupa PIN', 'Di mode HP saja, PIN hanya bisa diganti dengan menghapus data di HP ini.', 'Hapus dan mulai lagi', () => { ['cfg', 'data', 'queue', 'key'].forEach(store.del); location.reload(); }, true); return; }
    showGate('<div class="card glass">' + h2('Buat PIN baru', 'privasi') + '<div class="muted">Ketik kode rumah dari Code.gs untuk membuktikan ini HP kalian.</div>' + field('Kode rumah', '<input class="in" id="g-token2" type="password" autocomplete="off">') + '<button class="btn" id="g-reset">Lanjut</button></div><button class="btn ghost" id="g-back">Kembali</button>');
    $('#g-back').onclick = unlockScreen;
    $('#g-reset').onclick = async () => {
      const tk = $('#g-token2').value.trim(); const old = S.cfg.token; S.cfg.token = tk;
      try { await api('ping'); store.set('cfg', S.cfg); pinPass(); setPinFlow(true); } catch (e) { S.cfg.token = old; toast(e.code === 'BAD_CODE' ? 'Kode rumah salah.' : e.message); }
    };
  }
  function enterApp() {
    S.unlocked = true; gate().hidden = true; $('#boot').hidden = true; $('#app').hidden = false; $('#nav').hidden = false;
    if (!$('#fab')) { const f = document.createElement('button'); f.id = 'fab'; f.setAttribute('data-act', 'fab'); f.setAttribute('aria-label', 'Catat cepat'); f.innerHTML = PLUS; document.body.appendChild(f); }
    $('#fab').hidden = false;
    renameCats(); render(); sync();
  }
  let hiddenAt = 0;
  const autoLockMin = () => Number(store.get('autolock', 2));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); document.body.classList.add('veil'); if (autoLockMin() === 0 && S.unlocked) lock(); return; }
    document.body.classList.remove('veil');
    if (S.unlocked && hiddenAt && Date.now() - hiddenAt > autoLockMin() * 60000) { lock(); return; }
    if (S.unlocked) sync();
  });
  window.addEventListener('online', () => { if (S.unlocked) sync(); });
  window.addEventListener('pagehide', () => { document.body.classList.add('veil'); });
  window.addEventListener('pageshow', () => { if (!document.hidden) document.body.classList.remove('veil'); });

  function boot() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    if (!S.cfg || !S.cfg.pinHash) { S.cfg = null; if (store.get('invited', false)) connectScreen(); else inviteScreen(); return; }
    unlockScreen();
  }
  // Kode undangan, ditanya sekali sebelum HP pertama kali dipasang. Yang disimpan di kode hanya hasil acakannya.
  const INVITE_HASH = '0460bc79b6046038a0a4c0f4ab45a7d504a6f12c8ecc9c35a89c73d8c9ae1aa4';
  function inviteScreen(err) {
    showGate('<div class="card glass">' + h2('Kode undangan', 'privasi') + '<div class="muted">Minta kode undangan ke orang yang membagikan everyday. kepadamu. Kode ini hanya ditanya sekali di HP ini.</div>' +
      field('Kode undangan', '<input class="in" id="g-invite" type="password" autocomplete="off" autocapitalize="off" spellcheck="false">') +
      (err ? '<div class="notice">' + esc(err) + '</div>' : '') + '<button class="btn" id="g-invite-ok">Lanjut</button></div>');
    const go = () => {
      const v = $('#g-invite').value.replace(/\s+/g, '');
      if (!v) { inviteScreen('Isi kode undangan dulu.'); return; }
      if (window.AKHash.inviteHash(v) !== INVITE_HASH) { inviteScreen('Kode undangan belum cocok. Periksa lagi ke orang yang membagikannya.'); return; }
      store.set('invited', true); connectScreen();
    };
    $('#g-invite-ok').onclick = go;
    $('#g-invite').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }
  // untuk uji otomatis
  window.EDApp = { S: S, VIEWS: VIEWS, render: render, save: save, list: list, billDue: billDue, nextDate: nextDate, occurrences: occurrences, agendaOn: agendaOn, txMonth: txMonth, enterApp: enterApp, A: A };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
