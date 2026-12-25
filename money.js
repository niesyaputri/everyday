/**
 * ============================================================
 *  everyday. — money.js
 *  Membaca teks notifikasi bank, QRIS, dompet digital, pesan
 *  WhatsApp, atau hasil foto invoice, lalu mengambil:
 *  jumlah, toko atau penerima, tanggal, jam, kategori, dompet.
 * ============================================================
 */
(function (root) {
  'use strict';
  var KEYS = [
    ['Dapur', /(supermarket|superindo|hypermart|lotte|transmart|ranch|grand lucky|carrefour|alfamart|alfamidi|indomaret|lawson|sayur|buah|pasar|grocer|segar|fresh|bakery|daging|ikan|beras|telur)/],
    ['Makan', /(resto|restoran|rumah makan|warung|cafe|kafe|coffee|kopi|starbucks|janji jiwa|kfc|mcd|mcdonald|burger|pizza|bakso|soto|sate|ayam|gofood|grabfood|shopeefood|makan|food|kitchen|dimsum|sushi|martabak)/],
    ['Listrik', /(pln|listrik|token)/],
    ['Air', /(pdam|palyja|aetra|air minum|galon)/],
    ['Internet', /(indihome|biznet|first ?media|myrepublic|iconnet|internet|wifi|cbn)/],
    ['Pulsa', /(pulsa|paket data|telkomsel|xl|indosat|tri|smartfren|by\.u)/],
    ['Sekolah', /(sekolah|sdit|spp|les|kursus|buku|alat tulis|gramedia|seragam|yayasan)/],
    ['Transport', /(spbu|pertamina|shell|bensin|bbm|parkir|tol|e-?toll|gojek|goride|gocar|grab|maxim|krl|mrt|transjakarta|kereta|charging|spklu|isi daya)/],
    ['Hiburan', /(bioskop|cgv|xxi|cinepolis|timezone|tiket|ticket|wahana|zoo|museum|playground|karaoke)/],
    ['Langganan', /(netflix|spotify|youtube|disney|vidio|apple\.com|icloud|google one|prime video|langganan)/],
    ['Rumah', /(ace hardware|informa|ikea|mitra10|depo bangunan|listrik rumah|tukang|laundry|gas|elpiji)/],
    ['Kebutuhan diri', /(watsons|guardian|sociolla|salon|barber|apotek|apotik|kimia farma|century|klinik|dokter)/],
    ['Asuransi', /(asuransi|prudential|allianz|axa|manulife|bpjs)/],
    ['Perawatan mobil', /(bengkel|servis|service|ban|oli|cuci mobil|auto2000)/],
    ['Liburan', /(hotel|villa|traveloka|tiket\.com|agoda|airbnb|garuda|citilink|lion air|airasia)/]
  ];
  var BULAN = { jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, jul: 7, juli: 7, agu: 8, agt: 8, agustus: 8, aug: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12 };
  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  function toNumber(s) {
    s = String(s).replace(/\s/g, '');
    // 1.234.567,89 atau 1,234,567.89 atau 86500
    var m = s.match(/^(\d{1,3}(?:[.,]\d{3})+|\d+)(?:([.,])(\d{1,2}))?$/);
    if (!m) return 0;
    var whole = m[1].replace(/[.,]/g, '');
    return Number(whole) || 0;
  }

  function findAmount(t) {
    var best = 0, score = -1, re = /(rp\.?|idr)\s*:?\s*([\d][\d.,\s]*\d|\d)/gi, m;
    while ((m = re.exec(t))) {
      var n = toNumber(m[2].replace(/[.,]$/, ''));
      var ctx = t.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
      var sc = 1;
      if (/(total|jumlah|nominal|sebesar|bayar|pembayaran|transfer|grand|tagihan|amount)/.test(ctx)) sc = 3;
      if (/(saldo|sisa|balance|cashback|diskon|potongan|kembali|admin|biaya admin)/.test(ctx)) sc = 0;
      if (n > 0 && (sc > score || (sc === score && n > best))) { best = n; score = sc; }
    }
    if (!best) {
      // foto struk tanpa "Rp": cari baris TOTAL
      var lines = t.split(/\n/);
      for (var i = 0; i < lines.length; i++) {
        if (/(grand ?total|total|jumlah|tagihan)/i.test(lines[i]) && !/(sub ?total|item|qty|kembali|tunai|cash)/i.test(lines[i])) {
          var mm = lines[i].match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:[.,]\d{2})?\s*$/);
          if (mm) { best = toNumber(mm[1]); break; }
        }
      }
    }
    return best;
  }

  function findDate(t) {
    var m = t.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
    if (m) { var y = Number(m[3]); if (y < 100) y += 2000; var mo = Number(m[2]), d = Number(m[1]); if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return y + '-' + pad(mo) + '-' + pad(d); }
    m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = t.match(/\b(\d{1,2})\s+([a-z]{3,9})\.?\s+(\d{4})\b/i);
    if (m && BULAN[m[2].toLowerCase()]) return m[3] + '-' + pad(BULAN[m[2].toLowerCase()]) + '-' + pad(m[1]);
    return today();
  }
  function findTime(t) { var m = t.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?\s*(wib|wita|wit)?\b/i); return m ? pad(m[1]) + '.' + m[2] : ''; }

  function findMerchant(t) {
    var pats = [
      /(?:\bke|\bkepada|\bdi|\bmerchant|\bpenerima|\btujuan|\bto|\bat)\s*:?\s+([A-Z0-9][A-Za-z0-9&.'\- ]{2,40}?)(?=\s+(?:pada|tgl|tanggal|on|sebesar|senilai|dengan|via|berhasil|telah|rp|idr|\d{1,2}[\/\-.])|[.,\n]|$)/,
      /(?:merchant|toko|nama toko|penerima)\s*[:\-]\s*([^\n]{2,40})/i
    ];
    for (var i = 0; i < pats.length; i++) { var m = t.match(pats[i]); if (m) return tidy(m[1]); }
    // foto struk: baris pertama yang berupa nama
    var first = t.split(/\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 2 && /[a-z]/i.test(l) && !/\d{3,}/.test(l); })[0];
    return first ? tidy(first) : '';
  }
  function tidy(s) {
    s = String(s).replace(/\s+/g, ' ').trim().replace(/[.,:;\-]+$/, '');
    if (s === s.toUpperCase()) s = s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    return s.slice(0, 40);
  }
  function findWallet(t) {
    if (/(gopay|ovo|dana|shopeepay|linkaja|flip|jenius pay|e-?wallet|dompet digital)/i.test(t)) return 'Dompet digital';
    if (/(kartu kredit|credit card|cc \d{4})/i.test(t)) return 'Kartu kredit';
    if (/(tunai|cash)/i.test(t) && !/cashback/i.test(t)) return 'Tunai';
    return 'Rekening bersama';
  }
  function guessCat(text, merchant, learned) {
    var k = String(merchant || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40);
    if (learned && k && learned[k]) return learned[k];
    var t = (merchant + ' ' + text).toLowerCase();
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i][1].test(t)) return KEYS[i][0];
    return 'Lainnya';
  }

  function money(raw, learned) {
    var t = String(raw || '').replace(/\r/g, '');
    var amount = findAmount(t);
    var merchant = findMerchant(t);
    return { amount: amount, merchant: merchant, date: findDate(t), time: findTime(t), wallet: findWallet(t), cat: guessCat(t, merchant, learned) };
  }
  var api = { money: money, toNumber: toNumber };
  root.EDParse = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
