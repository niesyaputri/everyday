/**
 * ============================================================
 *  everyday. — Code.gs  (versi 1.6.0)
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
 *   7. Opsional: jalankan pasangSinkronKalender supaya agenda,
 *      perjalanan, tanggal penting, tagihan, dan perawatan rumah
 *      masuk ke kalender everyday. di Google Calendar setiap 15 menit,
 *      lengkap dengan pengingat yang muncul sebagai notifikasi di HP.
 *      Fungsi ini juga membuat folder Drive everyday. Memories untuk foto.
 * ============================================================
 */

const KODE_RUMAH = 'GANTI_DENGAN_KODE_RUMAH';
const EMAIL_PENGINGAT = [];            // contoh: ['putri@contoh.com', 'fajar@contoh.com']
const VERSI = '1.6.0';
// Nama kalender di Google Calendar untuk agenda everyday. Kosongkan ('') kalau tidak mau disambungkan.
const KALENDER_GOOGLE = 'everyday.';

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
  plan: 'Meal Planner',
  grocery: 'Belanja',
  exercise: 'Olahraga',
  habits: 'Kebiasaan',
  habitlog: 'Catatan Kebiasaan',
  goals: 'Family Goals',
  saves: 'Tabungan',
  memories: 'Memories',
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
    if (body.action === 'foto-unggah') return jsonOut(fotoUnggah_(body));
    if (body.action === 'foto') return jsonOut(fotoAmbil_(body));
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
  return { ok: true, data: out, serverTime: new Date().toISOString(), version: VERSI, calendarAt: waktuKalender_() };
}

function waktuKalender_() {
  try { return PropertiesService.getScriptProperties().getProperty('kalenderTerakhir') || ''; } catch (e) { return ''; }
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

/* ============ Sambungan ke Google Calendar (opsional) ============
 * Satu arah: everyday. ke Google Calendar. Ubah agenda di aplikasi everyday.,
 * bukan di Google Calendar, karena perubahan di Google Calendar akan ditimpa.
 */

/** Jalankan sekali: membuat kalender everyday. dan menyinkronkannya setiap 15 menit. */
function pasangSinkronKalender() {
  if (!KALENDER_GOOGLE) throw new Error('Isi KALENDER_GOOGLE dulu, misalnya everyday.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sinkronKalender') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sinkronKalender').timeBased().everyMinutes(15).create();
  sinkronKalender();
  try { Logger.log('Folder foto: ' + folderFoto_().getUrl()); } catch (e) { Logger.log('Folder foto belum bisa dibuat: ' + e); }
  Logger.log('Kalender ' + KALENDER_GOOGLE + ' tersambung. Bagikan kalender ini ke pasangan dari pengaturan Google Calendar.');
}

/** Menghentikan sinkron dan menghapus semua acara buatan everyday. dari Google Calendar. */
function hentikanSinkronKalender() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sinkronKalender') ScriptApp.deleteTrigger(t); });
  const ss = SpreadsheetApp.getActiveSpreadsheet(); const cal = kalender_(); const map = petaKalender_(ss);
  Object.keys(map).forEach(function (k) { hapusAcara_(cal, map[k]); });
  simpanPeta_(ss, {});
  PropertiesService.getScriptProperties().deleteProperty('kalenderTerakhir');
}

function sinkronKalender() {
  if (!KALENDER_GOOGLE) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(); const cal = kalender_(); const tz = cal.getTimeZone();
    const map = petaKalender_(ss); const want = rencanaKalender_(ss, tz);
    const mulai = Date.now(); let dibuat = 0;
    Object.keys(map).forEach(function (k) { if (!want[k]) { hapusAcara_(cal, map[k]); delete map[k]; } });
    Object.keys(want).forEach(function (k) {
      if (dibuat >= 60 || Date.now() - mulai > 240000) return;   // sisanya dilanjutkan 15 menit lagi
      const sp = want[k]; const h = sidik_(JSON.stringify(sp));
      if (map[k] && map[k].h === h) return;
      if (map[k]) hapusAcara_(cal, map[k]);
      try { const r = buatAcara_(cal, sp, tz); map[k] = { ev: r.ev, s: r.s, h: h }; dibuat++; }
      catch (e) { delete map[k]; Logger.log('Gagal membuat ' + sp.title + ': ' + e); }
    });
    simpanPeta_(ss, map);
    PropertiesService.getScriptProperties().setProperty('kalenderTerakhir', Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm"));
  } finally { lock.releaseLock(); }
}

function kalender_() {
  const ada = CalendarApp.getCalendarsByName(KALENDER_GOOGLE);
  if (ada.length) return ada[0];
  return CalendarApp.createCalendar(KALENDER_GOOGLE, { color: CalendarApp.Color.PURPLE, timeZone: 'Asia/Jakarta', summary: 'Dikirim otomatis dari aplikasi everyday.' });
}

function rencanaKalender_(ss, tz) {
  const want = {};
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const dulu = Utilities.formatDate(new Date(Date.now() - 31 * 86400000), tz, 'yyyy-MM-dd');
  const hariSebelum = 900;           // H-1 pukul 09.00 untuk acara seharian
  const mingguSebelum = 7 * 1440 - 540;
  const remind = { '30 menit sebelumnya': 30, '1 jam sebelumnya': 60, '1 hari sebelumnya': 1440, '3 hari sebelumnya': 4320 };
  const rp = function (n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); };
  const str = function (v) { return v === undefined || v === null ? '' : String(v); };
  readAll_(ss, 'agenda').forEach(function (a) {
    if (a.deleted || !a.date || a.status === 'Batal') return;
    const rep = { 'Setiap minggu': 'W', 'Setiap bulan': 'M', 'Setiap tahun': 'Y' }[a.repeat] || '';
    if (!rep && str(a.endDate || a.date) < dulu) return;
    const allDay = !a.start; let rem = remind[a.remind];
    if (allDay && rem >= 1440) rem = rem - 540; else if (allDay && rem) rem = hariSebelum;
    const who = Array.isArray(a.who) ? a.who.join(', ') : str(a.who);
    const desc = [who ? 'Untuk: ' + who : '', a.dress ? 'Dress code: ' + a.dress + (a.dressNote ? ', ' + a.dressNote : '') : '', a.bring ? 'Dibawa: ' + a.bring : '', a.link ? 'Link: ' + a.link : '', str(a.notes), 'Dari everyday.'].filter(String).join('\n');
    want['A:' + a.id] = { title: str(a.title), start: str(a.date).slice(0, 10), end: str(a.endDate || a.date).slice(0, 10), startTime: str(a.start), endTime: str(a.end), allDay: allDay, rec: rep, location: str(a.location), desc: desc, rem: rem ? [rem] : [] };
  });
  readAll_(ss, 'trips').forEach(function (t) {
    if (t.deleted || !t.from || str(t.to || t.from) < dulu) return;
    want['P:' + t.id] = { title: 'Perjalanan: ' + str(t.name), start: str(t.from).slice(0, 10), end: str(t.to || t.from).slice(0, 10), allDay: true, location: str(t.place), desc: [t.stay ? 'Menginap: ' + t.stay : '', 'Itinerary dan packing checklist ada di everyday.'].filter(String).join('\n'), rem: [mingguSebelum, hariSebelum] };
  });
  readAll_(ss, 'dates').forEach(function (d) {
    if (d.deleted || !d.date) return;
    const md = str(d.date).slice(5, 10); const y = today.slice(0, 4);
    want['D:' + d.id] = { title: str(d.name), start: y + '-' + md, end: y + '-' + md, allDay: true, rec: 'Y', desc: str(d.kind) + '\nDari everyday.', rem: [mingguSebelum, hariSebelum] };
  });
  readAll_(ss, 'bills').forEach(function (b) {
    if (b.deleted) return;
    const day = ('0' + Math.min(28, Math.max(1, Number(b.dueDay) || 1))).slice(-2);
    const ym = today.slice(0, 7); let due = ym + '-' + day;
    if (b.paidMonth === ym || due < today) { const p = ym.split('-').map(Number); const nx = new Date(p[0], p[1], 1); due = Utilities.formatDate(nx, tz, 'yyyy-MM') + '-' + day; }
    want['B:' + b.id] = { title: 'Tagihan ' + str(b.name) + ' ' + rp(b.amount), start: due, end: due, allDay: true, desc: 'Tandai lunas di everyday. setelah dibayar.', rem: [3 * 1440 - 540, hariSebelum] };
  });
  readAll_(ss, 'maint').forEach(function (m) {
    if (m.deleted || !m.next) return;
    const nx = str(m.next).slice(0, 10);
    want['R:' + m.id] = { title: 'Perawatan: ' + str(m.name), start: nx, end: nx, allDay: true, desc: [m.vendor ? 'Bengkel atau teknisi: ' + m.vendor : '', str(m.note), 'Tandai selesai di everyday.'].filter(String).join('\n'), rem: [mingguSebelum, hariSebelum] };
  });
  return want;
}

function buatAcara_(cal, sp, tz) {
  const tgl = function (s) { return Utilities.parseDate(s + ' 00:00', tz, 'yyyy-MM-dd HH:mm'); };
  const jam = function (s, j) { return Utilities.parseDate(s + ' ' + (j || '09:00'), tz, 'yyyy-MM-dd HH:mm'); };
  const opt = { location: sp.location || '', description: sp.desc || '' };
  let ev, seri = 0;
  let mulai = sp.allDay ? null : jam(sp.start, sp.startTime);
  let selesai = sp.allDay ? null : (sp.endTime ? jam(sp.end || sp.start, sp.endTime) : new Date(mulai.getTime() + 3600000));
  if (selesai && selesai <= mulai) selesai = new Date(mulai.getTime() + 3600000);
  if (sp.rec) {
    const r = CalendarApp.newRecurrence();
    if (sp.rec === 'W') r.addWeeklyRule(); else if (sp.rec === 'M') r.addMonthlyRule(); else r.addYearlyRule();
    ev = sp.allDay ? cal.createAllDayEventSeries(sp.title, tgl(sp.start), r, opt) : cal.createEventSeries(sp.title, mulai, selesai, r, opt);
    seri = 1;
  } else if (sp.allDay) {
    const akhir = tgl(sp.end || sp.start); akhir.setDate(akhir.getDate() + 1);
    ev = cal.createAllDayEvent(sp.title, tgl(sp.start), akhir, opt);
  } else ev = cal.createEvent(sp.title, mulai, selesai, opt);
  ev.removeAllReminders();
  (sp.rem || []).forEach(function (m) { if (m > 0 && m <= 40320) ev.addPopupReminder(m); });
  return { ev: ev.getId(), s: seri };
}

function hapusAcara_(cal, it) {
  try {
    if (it.s) { const s = cal.getEventSeriesById(it.ev); if (s) s.deleteEventSeries(); }
    else { const e = cal.getEventById(it.ev); if (e) e.deleteEvent(); }
  } catch (e) { Logger.log('Lewati ' + it.ev + ': ' + e); }
}

function sidik_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)); }

function petaKalender_(ss) {
  const sh = ss.getSheetByName('_Kalender Google'); const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(function (r) { if (r[0]) map[String(r[0])] = { ev: String(r[1]), s: Number(r[2]) || 0, h: String(r[3]) }; });
  return map;
}

function simpanPeta_(ss, map) {
  let sh = ss.getSheetByName('_Kalender Google');
  if (!sh) { sh = ss.insertSheet('_Kalender Google'); sh.hideSheet(); }
  sh.clearContents();
  const rows = [['kunci', 'idAcara', 'seri', 'sidik']].concat(Object.keys(map).map(function (k) { return [k, map[k].ev, map[k].s, map[k].h]; }));
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
}

/* ============ Foto memories di Google Drive ============ */

function folderFoto_() {
  const props = PropertiesService.getScriptProperties(); const id = props.getProperty('folderFoto');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = DriveApp.createFolder('everyday. Memories'); props.setProperty('folderFoto', f.getId()); return f;
}

function fotoUnggah_(b) {
  const mime = String(b.mime || '');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
  if (!ext) return { ok: false, error: 'BAD_FILE', message: 'Jenis file foto tidak didukung.' };
  const data = String(b.data || '');
  if (!data || data.length > 6000000) return { ok: false, error: 'BAD_FILE', message: 'Foto terlalu besar.' };
  let bytes; try { bytes = Utilities.base64Decode(data); } catch (e) { return { ok: false, error: 'BAD_FILE', message: 'Foto tidak terbaca.' }; }
  const name = 'memories-' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd-HHmmss') + '.' + ext;
  const file = folderFoto_().createFile(Utilities.newBlob(bytes, mime, name));
  return { ok: true, id: file.getId() };
}

/** Hanya foto di folder everyday. Memories yang bisa diambil. */
function fotoAmbil_(b) {
  const id = String(b.id || '');
  if (!/^[A-Za-z0-9_\-]{8,80}$/.test(id)) return { ok: false, error: 'NOT_FOUND', message: 'Foto tidak ditemukan.' };
  let file; try { file = DriveApp.getFileById(id); } catch (e) { return { ok: false, error: 'NOT_FOUND', message: 'Foto tidak ditemukan.' }; }
  const folderId = folderFoto_().getId(); let inside = false; const ps = file.getParents();
  while (ps.hasNext()) { if (ps.next().getId() === folderId) inside = true; }
  if (!inside || file.isTrashed()) return { ok: false, error: 'NOT_FOUND', message: 'Foto tidak ditemukan.' };
  const blob = file.getBlob(); const bytes = blob.getBytes();
  if (bytes.length > 4000000) return { ok: false, error: 'BAD_FILE', message: 'Foto terlalu besar.' };
  return { ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(bytes) };
}
