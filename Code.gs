/**
 * ============================================================
 *  everyday. — Code.gs  (versi 1.4.0)
 *  Penghubung aplikasi everyday. dengan Google Sheet bersama.
 *
 *  Cara pasang singkat (lengkapnya ada di Panduan):
 *   1. Buat Google Sheet baru, lalu Ekstensi > Apps Script.
 *   2. Hapus isi Code.gs bawaan, tempel seluruh file ini.
 *   3. Ganti KODE_RUMAH di bawah dengan kode rahasia kalian
 *      (minimal 10 huruf dan angka, jangan nama atau tanggal lahir). Kode ini diketik di kedua
 *      HP saat pertama kali menyambungkan.
 *   4. Jalankan fungsi siapkanSheet sekali (izinkan aksesnya).
 *   5. Terapkan > Penerapan baru > Aplikasi web,
 *      Jalankan sebagai: Saya, Akses: Siapa saja.
 *      Salin URL aplikasi web, lalu tempel di aplikasi everyday.
 *   6. Opsional: isi EMAIL_PENGINGAT lalu jalankan
 *      pasangPengingatHarian supaya ada email pengingat setiap pagi.
 * ============================================================
 */

const KODE_RUMAH = 'GANTI_DENGAN_KODE_RUMAH';
const EMAIL_PENGINGAT = [];            // contoh: ['putri@contoh.com', 'fajar@contoh.com']
const VERSI = '1.4.0';

// Nama tab di Sheet untuk setiap jenis data.
const TABEL = {
  tx: 'Transaksi',
  bills: 'Tagihan',
  specials: 'Acara Khusus',
  agenda: 'Agenda',
  todos: 'To-do',
  dates: 'Tanggal Penting',
  notes: 'Notes',
  meals: 'Jurnal Makan',
  trips: 'Perjalanan',
  itin: 'Itinerary',
  pack: 'Packing',
  maint: 'Perawatan Rumah',
  settings: 'Pengaturan'
};
const KOLOM_DASAR = ['id', 'updatedAt', 'updatedBy', 'deleted'];

function doGet() {
  return jsonOut({ ok: true, app: 'everyday.', version: VERSI });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents || '{}'); }
  catch (err) { return jsonOut({ ok: false, error: 'BAD_JSON' }); }
  if (!KODE_RUMAH || KODE_RUMAH === 'GANTI_DENGAN_KODE_RUMAH') return jsonOut({ ok: false, error: 'NO_CODE', message: 'Kode rumah di Code.gs belum diganti.' });
  if (String(KODE_RUMAH).length < 10) return jsonOut({ ok: false, error: 'NO_CODE', message: 'Kode rumah di Code.gs terlalu pendek. Pakai minimal 10 huruf dan angka.' });
  // Kunci sementara kalau kode rumah salah berkali-kali (melindungi dari tebak-tebakan).
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('gagal') || 0);
  if (fails >= 10) return jsonOut({ ok: false, error: 'LOCKED', message: 'Terlalu banyak kode rumah salah. Coba lagi dalam 1 jam.' });
  if (!sameText_(String(body.token || ''), KODE_RUMAH)) {
    cache.put('gagal', String(fails + 1), 3600);
    Utilities.sleep(1000);
    return jsonOut({ ok: false, error: 'BAD_CODE', message: 'Kode rumah salah.' });
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    if (body.action === 'ping') return jsonOut({ ok: true, version: VERSI });
    if (body.action === 'sync') return jsonOut(sync_(body.rows || []));
    return jsonOut({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) {
    return jsonOut({ ok: false, error: 'SERVER', message: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function sameText_(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Menyimpan perubahan dari HP, lalu mengirim balik semua data terbaru. */
function sync_(rows) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const byTable = {};
  if (!Array.isArray(rows)) rows = [];
  rows.slice(0, 500).forEach(function (r) {
    if (!r || !Object.prototype.hasOwnProperty.call(TABEL, r.table) || !r.row || typeof r.row !== 'object') return;
    if (!/^[A-Za-z0-9_\-]{1,64}$/.test(String(r.row.id || ''))) return;
    const clean = {};
    Object.keys(r.row).slice(0, 40).forEach(function (k) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(k)) return;
      let v = r.row[k];
      if (typeof v === 'string' && v.length > 8000) v = v.slice(0, 8000);
      if (v && typeof v === 'object' && JSON.stringify(v).length > 8000) return;
      clean[k] = v;
    });
    (byTable[r.table] = byTable[r.table] || []).push(clean);
  });
  Object.keys(byTable).forEach(function (t) { upsert_(ss, t, byTable[t]); });
  const out = {};
  Object.keys(TABEL).forEach(function (t) { out[t] = readAll_(ss, t); });
  return { ok: true, data: out, serverTime: new Date().toISOString(), version: VERSI };
}

function sheetFor_(ss, table) {
  let sh = ss.getSheetByName(TABEL[table]);
  if (!sh) {
    sh = ss.insertSheet(TABEL[table]);
    sh.getRange(1, 1, 1, KOLOM_DASAR.length).setValues([KOLOM_DASAR]);
    styleHeader_(sh);
  }
  return sh;
}

function headers_(sh) {
  const last = Math.max(sh.getLastColumn(), 1);
  return sh.getRange(1, 1, 1, last).getValues()[0].map(String).filter(function (h) { return h; });
}

function upsert_(ss, table, items) {
  const sh = sheetFor_(ss, table);
  let head = headers_(sh);
  // Tambah kolom baru kalau ada isian yang belum punya kolom.
  const extra = [];
  items.forEach(function (it) {
    Object.keys(it).forEach(function (k) { if (head.indexOf(k) < 0 && extra.indexOf(k) < 0) extra.push(k); });
  });
  if (extra.length) {
    sh.getRange(1, head.length + 1, 1, extra.length).setValues([extra]);
    head = head.concat(extra);
    styleHeader_(sh);
  }
  const last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  const stamps = last > 1 ? sh.getRange(2, 2, last - 1, 1).getValues().map(function (r) { return String(fromCell_(r[0])); }) : [];
  const appends = [];
  items.forEach(function (it) {
    const vals = head.map(function (h) { return toCell_(it[h]); });
    const at = ids.indexOf(String(it.id));
    if (at >= 0) {
      if (String(it.updatedAt || '') < stamps[at]) return;   // data di Sheet lebih baru, biarkan
      sh.getRange(at + 2, 1, 1, head.length).setValues([vals]);
      stamps[at] = String(it.updatedAt || '');
    } else {
      appends.push(vals);
      ids.push(String(it.id)); stamps.push(String(it.updatedAt || ''));
    }
  });
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, head.length).setValues(appends);
}

function readAll_(ss, table) {
  const sh = ss.getSheetByName(TABEL[table]);
  if (!sh || sh.getLastRow() < 2) return [];
  const head = headers_(sh);
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  return vals.filter(function (r) { return r[0]; }).map(function (r) {
    const o = {};
    head.forEach(function (h, i) { o[h] = fromCell_(r[i]); });
    return o;
  });
}

function toCell_(v) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return v;
  if (typeof v === 'object') return "'" + JSON.stringify(v);
  return "'" + String(v);   // tanda petik: Sheet menyimpan apa adanya, tanggal dan nomor tidak diubah
}

function fromCell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss");
  if (v === true || v === false || typeof v === 'number') return v;
  const s = String(v);
  if (s === 'TRUE') return true;
  if (s === 'FALSE') return false;
  if (/^[\[{]/.test(s)) { try { return JSON.parse(s); } catch (e) {} }
  return s;
}

function styleHeader_(sh) {
  const last = sh.getLastColumn();
  sh.getRange(1, 1, 1, last).setBackground('#ECEAFB').setFontColor('#2E2A8F').setFontWeight('bold').setFontFamily('Poppins');
  sh.setFrozenRows(1);
}

/** Jalankan sekali: membuat semua tab dengan warna pastel. */
function siapkanSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABEL).forEach(function (t) { sheetFor_(ss, t); });
  const first = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  Logger.log('Sheet everyday. siap.');
}

function jsonOut(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ============ Pengingat email setiap pagi (opsional) ============ */

function pasangPengingatHarian() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'kirimPengingat') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('kirimPengingat').timeBased().atHour(6).everyDays(1).inTimezone('Asia/Jakarta').create();
}

function kirimPengingat() {
  if (!EMAIL_PENGINGAT.length) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = 'Asia/Jakarta';
  const today = new Date(Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') + 'T00:00:00');
  const lines = [];
  const daysTo = function (d) { return Math.round((d - today) / 86400000); };
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const fmt = function (d) { return d.getDate() + ' ' + bulan[d.getMonth()]; };

  readAll_(ss, 'bills').filter(function (b) { return !b.deleted; }).forEach(function (b) {
    const day = Number(b.dueDay) || 1;
    let due = new Date(today.getFullYear(), today.getMonth(), day);
    const ym = Utilities.formatDate(due, tz, 'yyyy-MM');
    if (b.paidMonth === ym || due < today) due = new Date(today.getFullYear(), today.getMonth() + 1, day);
    const n = daysTo(due);
    if (n === 0 || n === 1 || n === 3) lines.push('Tagihan ' + b.name + ' Rp' + Number(b.amount || 0).toLocaleString('id-ID') + ' jatuh tempo ' + (n === 0 ? 'hari ini' : fmt(due)) + '.');
  });
  readAll_(ss, 'dates').filter(function (d) { return !d.deleted && d.date; }).forEach(function (d) {
    const p = String(d.date).split('-');
    let next = new Date(today.getFullYear(), Number(p[1]) - 1, Number(p[2]));
    if (next < today) next = new Date(today.getFullYear() + 1, Number(p[1]) - 1, Number(p[2]));
    const n = daysTo(next);
    if (n === 0 || n === 1 || n === 7) lines.push(d.name + (n === 0 ? ' hari ini.' : ' pada ' + fmt(next) + '.'));
  });
  const todayStr = Utilities.formatDate(today, tz, 'yyyy-MM-dd');
  readAll_(ss, 'agenda').filter(function (a) { return !a.deleted && a.date === todayStr; }).forEach(function (a) {
    lines.push('Agenda hari ini: ' + (a.start ? a.start + ' ' : '') + a.title + (a.location ? ' di ' + a.location : '') + '.');
  });
  readAll_(ss, 'trips').filter(function (t) { return !t.deleted && t.from; }).forEach(function (t) {
    const p = String(t.from).split('-'); const n = daysTo(new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    if (n === 7 || n === 1 || n === 0) lines.push((n === 0 ? 'Hari ini berangkat: ' : 'Perjalanan ' + (n === 1 ? 'besok' : '7 hari lagi') + ': ') + t.name + (t.place ? ' ke ' + t.place : '') + '. Cek packing checklist di everyday.');
  });
  readAll_(ss, 'maint').filter(function (m) { return !m.deleted && m.next; }).forEach(function (m) {
    const p = String(m.next).split('-'); const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); const n = daysTo(d);
    if (n === 7 || n === 0) lines.push(m.name + (n === 0 ? ' dijadwalkan hari ini.' : ' dijadwalkan ' + fmt(d) + '.'));
  });
  if (!lines.length) return;
  MailApp.sendEmail({ to: EMAIL_PENGINGAT.join(','), subject: 'everyday. pengingat hari ini', body: lines.join('\n') + '\n\nDikirim otomatis oleh everyday.' });
}
