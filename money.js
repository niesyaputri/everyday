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
    ['Makan', /(resto|restoran|rumah makan|warung|cafe|kafe|coffee|kopi|starbucks|janji jiwa|kfc|mcd|mcdonald|burger|pizza|bakso|soto|sate|ayam|roti|nasi|mie|gofood|grabfood|shopeefood|makan|food|kitchen|dimsum|sushi|martabak)/],
    ['Listrik', /(pln|listrik|token)/],
    ['Air', /(pdam|palyja|aetra|air minum|galon)/],
    ['Internet', /(indihome|biznet|first ?media|myrepublic|iconnet|internet|wifi|cbn)/],
    ['Pulsa', /(pulsa|paket data|telkomsel|\bxl\b|indosat|\btri\b|smartfren|by\.u)/],
    ['Sekolah', /(sekolah|sdit|spp|\bles\b|kursus|buku|alat tulis|gramedia|seragam|yayasan)/],
    ['Transport', /(spbu|pertamina|shell|bensin|bbm|parkir|\btol\b|e-?toll|gojek|goride|gocar|grab|maxim|krl|mrt|transjakarta|kereta|charging|spklu|isi daya)/],
    ['Hiburan', /(bioskop|cgv|xxi|cinepolis|timezone|tiket|ticket|wahana|zoo|museum|playground|karaoke)/],
    ['Installment', /(cicilan|angsuran|installment|\bkpr\b|paylater|pay later|spaylater|kredivo|akulaku|home credit|indodana|atome|leasing|adira|\bfif\b|\bbfi\b|wom finance|mandiri tunas|bca finance|tenor|pinjaman)/],
    ['Subscription', /(netflix|spotify|youtube|disney|vidio|apple\.com|app ?store|google play|icloud|google one|prime video|langganan|subscription|annually|monthly plan)/],
    ['Rumah', /(ace hardware|informa|ikea|mitra10|depo bangunan|listrik rumah|tukang|laundry|\bgas\b|elpiji|stiker kaca|gorden|tirai|jam weker|jam dinding|rak |lampu)/],
    ['Kebutuhan diri', /(lip cream|lipstik|lipstick|lip tint|tint|skincare|serum|sunscreen|moisturizer|kosmetik|emina|wardah|make ?over|somethinc|scarlett|sabun|shampo|sampo|vitamin|kapsul|capsule|suplemen|natur-e|watsons|guardian|sociolla|salon|barber|apotek|apotik|kimia farma|century|klinik|dokter|griya sehat|\\bsehat\\b|kesehatan|terapi|fisioterapi|bekam|pijat|spa)/],
    ['Asuransi', /(asuransi|prudential|allianz|axa|manulife|bpjs)/],
    ['Perawatan mobil', /(bengkel|servis|service|\bban\b|\boli\b|cuci mobil|auto2000)/],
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
  function findTime(t) {
    var lab = t.match(/\b(?:jam|waktu|pukul|time)\s*:?\s*([01]?\d|2[0-3])[:.]([0-5]\d)/i);
    if (lab) return pad(lab[1]) + '.' + lab[2];
    var m = t.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?\s*(wib|wita|wit)?\b(?![.\/\-]\d)/i); return m ? pad(m[1]) + '.' + m[2] : ''; }
  // Baris jam di atas screenshot (status bar HP), misalnya "00:41 == wll", bukan bagian struk.
  function dropStatusBar(t) {
    var lines = t.split('\n'), out = [], n = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (n === 0 && l && /^\d{1,2}[:.]\d{2}(?![.\/\-]?\d)/.test(l) && !/[a-z]{4,}/i.test(l.replace(/^\d{1,2}[:.]\d{2}/, '')) && !/(rp|idr|wib|wita|wit)/i.test(l)) { n++; continue; }
      if (l && !/^\W*$/.test(l)) n++;
      out.push(lines[i]);
    }
    return out.join('\n');
  }
  var LABEL = /^(penerima|nama penerima|merchant|nama merchant|merchant name|nama toko|toko|tujuan|dibayar ke|bayar ke|kepada|penjual|outlet)\s*:?\s*(.*)$/i;
  function labelMerchant(t) {
    var lines = t.split('\n').map(function (l) { return l.trim(); });
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(LABEL); if (!m) continue;
      var rest = m[2].trim();
      if (/^(pan|id|nmid|account|rekening|no\b)/i.test(rest)) continue;          // Merchant PAN, Merchant ID: angka, bukan nama
      var cand = rest;
      if (!cand || !/[a-z]{3,}/i.test(cand)) {
        cand = '';
        for (var j = i + 1; j < Math.min(lines.length, i + 3); j++) { if (lines[j] && /[a-z]{3,}/i.test(lines[j]) && !LABEL.test(lines[j])) { cand = lines[j]; break; } }
      }
      cand = cand.replace(/\d{6,}/g, '').replace(/\s{2,}/g, ' ').trim();
      if (cand && /[a-z]{3,}/i.test(cand)) return tidy(cand);
    }
    return '';
  }

  // Toko yang namanya muncul sebagai judul struk, misalnya struk App Store.
  var KNOWN = [['App Store', /^app ?store\b/i], ['Google Play', /^google play\b/i], ['Apple', /^apple(\.com)?\s*$/i], ['Netflix', /^netflix\b/i], ['Spotify', /^spotify\b/i],
    ['YouTube Premium', /^youtube premium\b/i], ['Disney+ Hotstar', /^disney\+?/i], ['Vidio', /^vidio\b/i], ['Google One', /^google one\b/i], ['iCloud', /^icloud\+?\b/i]];
  function knownStore(t) {
    var lines = t.split('\n').map(function (l) { return l.trim(); });
    for (var i = 0; i < lines.length; i++) for (var k = 0; k < KNOWN.length; k++) {
      if (!KNOWN[k][1].test(lines[i])) continue;
      var items = lines.slice(i + 1, i + 3).map(function (l) { return l.replace(/(rp\.?|idr)\s*[\d.,]+/gi, '').trim(); })
        .filter(function (l) { return /[a-z]{2,}/i.test(l) && !/^(total|subtotal|tax|pajak|ppn)\b/i.test(l) && !/@/.test(l); });
      var item = items.sort(function (a, b) { return b.length - a.length; })[0] || '';
      return { name: KNOWN[k][0], item: item.slice(0, 60) };
    }
    return null;
  }
  function findMerchant(t) {
    var ks = knownStore(t); if (ks) return ks.item ? ks.name + ', ' + ks.item : ks.name;
    var lm = labelMerchant(t); if (lm) return lm;
    var pats = [
      /(?:\bke|\bkepada|\bdi|\bmerchant|\bpenerima|\btujuan|\bto|\bat)\s*:?\s+([A-Z0-9][A-Za-z0-9&.'\- ]{2,40}?)(?=\s+(?:pada|tgl|tanggal|on|sebesar|senilai|dengan|via|berhasil|telah|rp|idr|\d{1,2}[\/\-.])|[.,\n]|$)/,
      /(?:merchant|toko|nama toko|penerima)\s*[:\-]\s*([^\n]{2,40})/i
    ];
    for (var i = 0; i < pats.length; i++) { var m = t.match(pats[i]); if (m) return tidy(m[1]); }
    // foto struk: baris pertama yang berupa nama
    var first = t.split(/\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 2 && /[a-z]{3,}/i.test(l) && !/\d{3,}/.test(l) && !/@/.test(l) && !/^\W*(receipt|invoice|struk|bukti|transaksi|nota|kuitansi|e-?receipt|detail|rincian)\b/i.test(l) && !/[=©®¥]/.test(l); })[0];
    return first ? tidy(first.replace(/\d{6,}/g, '')) : '';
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
    var k2 = k.split(',')[0].trim(); if (learned && k2 && learned[k2]) return learned[k2];
    var t = (merchant + ' ' + text).toLowerCase();
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i][1].test(t)) return KEYS[i][0];
    return 'Lainnya';
  }

  function money(raw, learned) {
    var t = dropStatusBar(String(raw || '').replace(/\r/g, ''));
    var amount = findAmount(t);
    var merchant = findMerchant(t);
    return { amount: amount, merchant: merchant, date: findDate(t), time: findTime(t), wallet: findWallet(t), cat: guessCat(t, merchant, learned) };
  }
  // Daftar pesanan marketplace (misalnya screenshot Pesanan Saya di Shopee): satu baris per "Total N produk".
  var STATUS = /\s*(belum bayar|dikemas|dikirim|diterima|selesai|dibatalkan|pengembalian|menunggu)\s*$/i;
  var JUNK = /^(pesanan saya|semua|belum bayar|dikemas|dikirim|selesai|lihat semua|hubungi penjual|lacak|nilai|ajukan pengembalian|kamu mungkin juga suka|beli lagi|tampilkan rincian|chat|batalkan pesanan)\b|estimasi tiba|pesanan (telah|akan)|^\W*$/i;
  function cleanItem(s, shop) {
    s = String(s || '').replace(/[\u2018\u2019\u201C\u201D]/g, "'").trim();
    var low = s.toLowerCase();
    // potong teks gambar produk di depan: mulai dari NEW!, atau dari nama merek toko
    var cut = -1, nw = low.search(/\bnew!?\s/);
    if (nw > 0 && nw <= 30) cut = nw;
    var brand = String(shop || '').split(/\s+/).filter(function (w) { return w.length >= 3 && !/^(official|shop|store|indonesia|mall|ori)$/i.test(w); })[0];
    if (brand) { var bi = low.indexOf(brand.toLowerCase()); if (bi > 0 && bi <= 30 && (cut < 0 || bi < cut)) cut = bi; }
    if (cut > 0) s = s.slice(cut);
    // buang potongan pendek atau simbol di awal, misalnya ". ~", "=a 24"
    var w = s.split(/\s+/);
    while (w.length > 2 && !/^[A-Za-z][A-Za-z'\-!]{2,}/.test(w[0])) w.shift();
    return w.join(' ').replace(/^[^A-Za-z0-9]+/, '').trim();
  }
  function tabLine(l) { var n = (l.match(/belum bayar|dikemas|dikirim|selesai|pengembalia|semua/gi) || []).length; return n >= 2; }
  function cleanShop(l) {
    return tidy(l.replace(STATUS, '').replace(/\b(mall|ori|star\+?|star|live|preferred|official\s*$)\b/gi, ' ').replace(/[|•·®]+/g, ' ').replace(/^\W+|\W+$/g, '')) || '';
  }
  function orders(raw, learned) {
    var t = String(raw || '').replace(/\r/g, '');
    var lines = t.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var out = [], start = 0;
    var isShopee = /shopee|pesanan saya|total \d+ produk/i.test(t);
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/total\s*(\d+)\s*produk\s*:?\s*(?:rp\.?|idr)?\s*([\d][\d.,]*\d|\d)/i);
      if (!m) continue;
      var block = lines.slice(start, i), shop = '', status = '', item = '', si = -1;
      for (var j = 0; j < block.length; j++) {
        var sm = block[j].match(STATUS);
        if (sm && block[j].length > sm[0].length + 2 && !tabLine(block[j])) { shop = cleanShop(block[j]); status = sm[1].toLowerCase(); si = j; }
      }
      var cands = [], vi = -1;
      for (var k = si + 1; k < block.length; k++) {
        var l = block[k];
        if (/\bx\s?\d+\s*$/i.test(l) && vi < 0) { vi = cands.length; continue; }
        if (JUNK.test(l) || tabLine(l) || /(rp\.?|idr)\s*\d/i.test(l) || !/[a-z]{3,}/i.test(l)) continue;
        cands.push(l);
      }
      item = (vi > 0 ? cands[vi - 1] : cands[0]) || '';
      item = cleanItem(item.replace(/\s*(\.{2,}|…)\s*$/, ''), shop).slice(0, 80);
      var total = toNumber(m[2]);
      var who = item + ' ' + shop, kd = KEYS.filter(function (x) { return x[0] === 'Kebutuhan diri'; })[0];
      if (total > 0) out.push({ shop: shop, item: item, count: Number(m[1]) || 1, total: total, status: status,
        cat: (learned && shop && learned[shop.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40)]) || (kd && kd[1].test(who.toLowerCase()) ? 'Kebutuhan diri' : guessCat(who, '', learned)), unpaid: status === 'belum bayar' });
      start = i + 1;
    }
    return { market: isShopee ? 'Shopee' : 'Belanja online', list: out, wallet: isShopee ? 'Dompet digital' : findWallet(t) };
  }

  // ---------- Catatan lewat suara: satu kalimat panjang bisa berisi beberapa pengeluaran di beberapa hari ----------
  var UNIT = { nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
  var SLANG = { gopek: 500, cepek: 100, seceng: 1000, goceng: 5000, ceban: 10000, gocap: 50000, cepe: 100 };
  var HARI = { minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };
  var FILL = /^(terus|trus|terus juga|lalu|habis itu|abis itu|habis|abis|kemudian|dan|sama|juga|pertama|kedua|ketiga|terakhir|oh iya|oh ya|eh|nah|jadi|aku|saya|kita|kami|tuh|deh|sih|ya|yang|untuk|buat|itu|ini|total|totalnya|seharga|sebesar|harganya|sekitar|kira kira|kurang lebih|tadi|udah|sudah|pakai|pake|pas)$/;
  function addDaysStr(d, n) { var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
  function isNumWord(w) { return UNIT[w] != null || SLANG[w] != null || /^(sepuluh|sebelas|seratus|seribu|sejuta|setengah|belas|puluh|ratus|ribu|rb|k|juta|jt|rupiah|perak)$/.test(w) || /^(rp\.?)?\d[\d.,]*(rb|k|jt|ribu|juta)?$/.test(w); }
  // Mengubah kata bilangan menjadi angka. Mengembalikan null kalau bukan nominal uang.
  function wordsToNumber(ws) {
    var total = 0, cur = 0, small = 0, scaled = false, money = false, lastScale = 0, anyDigit = false;
    function flushSmall() { cur += small; small = 0; }
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i], m;
      if (w === 'rupiah' || w === 'perak') { money = true; continue; }
      if (SLANG[w] != null) { flushSmall(); cur += SLANG[w]; money = true; continue; }
      if ((m = /^(rp\.?)?(\d[\d.,]*)(rb|k|jt|ribu|juta)?$/.exec(w))) {
        if (m[1]) money = true; anyDigit = true;
        var d = m[2], n;
        if (m[3] || /^(ribu|rb|k|juta|jt)$/.test(ws[i + 1] || '')) n = Number(d.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
        else n = Number(d.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(/[.,]\d{1,2}$/, ''));
        if (!isFinite(n)) return null;
        flushSmall(); cur += n;
        if (m[3]) { var sc = /^(jt|juta)$/.test(m[3]) ? 1e6 : 1e3; total += cur * sc; cur = 0; scaled = true; lastScale = sc; }
        continue;
      }
      if (UNIT[w] != null) { small = UNIT[w]; continue; }
      if (w === 'sepuluh') { flushSmall(); cur += 10; continue; }
      if (w === 'sebelas') { flushSmall(); cur += 11; continue; }
      if (w === 'belas') { cur += small + 10; small = 0; continue; }
      if (w === 'puluh') { cur += (small || 1) * 10; small = 0; continue; }
      if (w === 'seratus') { flushSmall(); cur += 100; continue; }
      if (w === 'ratus') { cur += (small || 1) * 100; small = 0; continue; }
      if (w === 'setengah') {
        if (lastScale && cur === 0 && small === 0) { total += lastScale / 2; continue; }
        flushSmall(); cur += 0.5; continue;
      }
      if (w === 'seribu' || w === 'sejuta' || w === 'ribu' || w === 'rb' || w === 'k' || w === 'juta' || w === 'jt') {
        flushSmall(); var s2 = /^(sejuta|juta|jt)$/.test(w) ? 1e6 : 1e3;
        total += (w === 'seribu' || w === 'sejuta' ? 1 + cur : (cur || 1)) * s2; cur = 0; scaled = true; lastScale = s2; continue;
      }
    }
    flushSmall(); total += cur; total = Math.round(total);
    if (!total) return null;
    if (!scaled && !money && total < 500) return null;
    if (!scaled && !money && !anyDigit && total < 1000) return null;
    return { n: total, words: !anyDigit };
  }
  function parseDateWords(ws, i, t) {
    // Mengembalikan { date, len, said } kalau ws[i..] adalah penanda tanggal.
    var w = ws[i], w1 = ws[i + 1] || '', w2 = ws[i + 2] || '', w3 = ws[i + 3] || '', m;
    if (w === 'hari' && w1 === 'ini') return { date: t, len: 2, said: 'hari ini' };
    if (w === 'tadi' && /^(pagi|siang|sore|malam)$/.test(w1)) return { date: t, len: 2, said: 'tadi ' + w1 };
    if (w === 'kemarin' && w1 === 'lusa') return { date: addDaysStr(t, -2), len: 2, said: 'kemarin lusa' };
    if (w === 'kemarin' || w === 'kemaren') return { date: addDaysStr(t, -1), len: /^(pagi|siang|sore|malam)$/.test(w1) ? 2 : 1, said: 'kemarin' };
    var nWord = UNIT[w] != null && w !== 'se' ? UNIT[w] : /^\d{1,2}$/.test(w) ? Number(w) : null;
    if (nWord != null && w1 === 'hari' && (w2 === 'lalu' || w2 === 'yang' && w3 === 'lalu' || w2 === 'kemarin' || w2 === 'sebelumnya')) return { date: addDaysStr(t, -nWord), len: w2 === 'yang' ? 4 : 3, said: nWord + ' hari lalu' };
    if ((w === 'seminggu' && w1 === 'lalu') || (w === 'minggu' && w1 === 'lalu')) return { date: addDaysStr(t, -7), len: 2, said: 'seminggu lalu', rough: true };
    var off = w === 'hari' ? 1 : 0; var dn = ws[i + off];
    if (HARI[dn] != null && !(!off && dn === 'minggu' && /^(lalu|ini|depan|kemarin)$/.test(ws[i + off + 1] || ''))) {
      var now = new Date(t + 'T12:00:00').getDay(); var back = (now - HARI[dn] + 7) % 7;
      var len = off + 1; if (ws[i + len] === 'kemarin' || ws[i + len] === 'lalu') { len++; if (!back) back = 7; }
      return { date: addDaysStr(t, -back), len: len, said: 'hari ' + dn };
    }
    var j = i + (w === 'tanggal' || w === 'tgl' ? 1 : 0), dd = ws[j];
    if (/^\d{1,2}$/.test(dd || '') && (j > i || BULAN[ws[j + 1]])) {
      var day = Number(dd), mo = BULAN[ws[j + 1]] || 0, d0 = new Date(t + 'T12:00:00'), y = d0.getFullYear(), L = j - i + 1 + (mo ? 1 : 0);
      if (!mo) { mo = d0.getMonth() + 1; if (day > d0.getDate()) { mo -= 1; if (!mo) { mo = 12; y -= 1; } } }
      else if (mo > d0.getMonth() + 1 || (mo === d0.getMonth() + 1 && day > d0.getDate())) y -= 1;
      if (day < 1 || day > 31) return null;
      return { date: y + '-' + pad(mo) + '-' + pad(day), len: L, said: 'tanggal ' + day };
    }
    return null;
  }
  function spoken(raw, opt) {
    opt = opt || {}; var t = opt.today || today();
    var text = String(raw || '').replace(/\r/g, ' ');
    // Pecah per kalimat dan per koma, lalu per kata. Tanda titik di dalam angka tetap dipertahankan.
    var parts = text.replace(/\brp\.?\s+(?=\d)/gi, 'Rp').replace(/(\d)\.(?=\d)/g, '$1\u00a7').replace(/(\d),(?=\d)/g, '$1\u00a4')
      .split(/(?:[.!?;\n]+|,\s*|\s+(?=(?:terus|trus|habis itu|abis itu|kemudian)\b))/i).map(function (x) { return String(x || '').replace(/\u00a7/g, '.').replace(/\u00a4/g, ','); });
    var items = [], curDate = t, curSaid = '', curRough = false, anyDateSaid = false;
    parts.forEach(function (part) {
      var prep = String(part).replace(/[()"“”]/g, ' ').replace(/(\d)\s*(rb|ribu|k|jt|juta)\b/gi, '$1 $2');
      var ow = prep.split(/\s+/).filter(Boolean), ws = ow.map(function (w) { return w.toLowerCase().replace(/[!?:]+$/, ''); });
      var i = 0, buf = [], segItems = [], dateInPart = false;
      while (i < ws.length) {
        var dm = parseDateWords(ws, i, t);
        if (dm) {
          if (!dateInPart) segItems.forEach(function (it) { it.date = dm.date; it.said = dm.said; it.rough = dm.rough; });
          curDate = dm.date; curSaid = dm.said; curRough = !!dm.rough; anyDateSaid = true; dateInPart = true;
          if (buf.length && segItems.length) { segItems[segItems.length - 1].after = (segItems[segItems.length - 1].after || []).concat(buf); buf = []; }
          i += dm.len; continue;
        }
        if (isNumWord(ws[i]) && ws[i] !== 'se') {
          var j = i; while (j < ws.length && isNumWord(ws[j])) j++;
          var nm = wordsToNumber(ws.slice(i, j));
          if (nm) { segItems.push({ before: buf, amount: nm.n, date: curDate, said: curSaid, rough: curRough }); buf = []; i = j; continue; }
        }
        buf.push(i); i++;
      }
      var real = function (ix) { return ix.some(function (k) { return !FILL.test(ws[k]); }); };
      if (buf.length) {
        if (segItems.length) segItems[segItems.length - 1].after = (segItems[segItems.length - 1].after || []).concat(buf);
        else if (real(buf) && guessCat(buf.map(function (k) { return ws[k]; }).join(' '), '', opt.learned) !== 'Lainnya') segItems.push({ before: buf, amount: 0, date: curDate, said: curSaid, rough: curRough });
      }
      segItems.forEach(function (it) {
        var ix = (it.before && real(it.before)) ? it.before.concat(it.after && real(it.after) ? it.after : []) : (it.after || []);
        while (ix.length && FILL.test(ws[ix[0]])) ix = ix.slice(1);
        while (ix.length && FILL.test(ws[ix[ix.length - 1]])) ix = ix.slice(0, -1);
        var note = ix.map(function (k) { return ow[k]; }).join(' ').replace(/[,.;]+$/, '').replace(/\s+/g, ' ').trim();
        var all = (it.before || []).concat(it.after || []).map(function (k) { return ws[k]; }).join(' ');
        var flags = [];
        if (!it.amount) flags.push('Jumlahnya belum terdengar');
        if (!note) flags.push('Belum jelas untuk apa');
        if (it.rough) flags.push('Cek tanggalnya');
        note = note.replace(/\b(pakai|pake|lewat|via)\s+(gopay|ovo|dana|shopeepay|linkaja|tunai|cash|kartu kredit|transfer)\b/gi, '').replace(/\s+/g, ' ').trim();
        note = note ? note.charAt(0).toUpperCase() + note.slice(1) : '';
        var wallet = /(gopay|ovo|\bdana\b|shopeepay|linkaja|kartu kredit|tunai|cash)/.test(all) ? findWallet(all) : '';
        items.push({ amount: it.amount, note: note, date: it.date, dateSaid: it.said, cat: guessCat(all, note, opt.learned), wallet: wallet, flags: flags });
      });
    });
    items.forEach(function (x) { if (!x.dateSaid) x.dateGuess = true; });
    return { items: items, anyDateSaid: anyDateSaid };
  }
  var api = { money: money, orders: orders, toNumber: toNumber, spoken: spoken, wordsToNumber: wordsToNumber };
  root.EDParse = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
