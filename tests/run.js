// Bağımlılıksız test koşucusu: node tests/run.js
var path = require('path');
var L = require(path.join(__dirname, '..', 'logic.js'));
var P = require(path.join(__dirname, '..', 'program.js'));

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function eq(a, b, msg) {
  var ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) throw new Error((msg || '') + ' beklenen ' + jb + ', gelen ' + ja);
}

function ex(sessionKey, exKey) {
  return P.sessions[sessionKey].exercises.filter(function (e) { return e.key === exKey; })[0];
}

console.log('Gün seçimi');
// 2026-12-07 Pazartesi
var week = {
  '2026-12-07': 'ustA', '2026-12-08': 'altA', '2026-12-09': null, '2026-12-10': null,
  '2026-12-11': 'ustB', '2026-12-12': 'bonus', '2026-12-13': 'altB'
};
Object.keys(week).forEach(function (d) {
  test(d + ' → ' + week[d], function () { eq(L.sessionForDate(d, P).key, week[d]); });
});
test('Çarşamba etiketi dinlenme', function () {
  var s = L.sessionForDate('2026-12-09', P);
  eq([s.rest, s.label, s.dayName], [true, 'Dinlenme — esneme', 'Çarşamba']);
});
test('Cumartesi etiketi bonus (isteğe bağlı)', function () {
  eq(L.sessionForDate('2026-12-12', P).label, 'Bonus (isteğe bağlı)');
});
test('hafta başı Pazartesi (Pazar bir önceki Pazartesiye bağlı)', function () {
  eq(L.weekStart('2026-12-13'), '2026-12-07');
  eq(L.weekStart('2026-12-07'), '2026-12-07');
  eq(L.weekStart('2027-01-03'), '2026-12-28');
});

console.log('Dinlenme süresi çözümleme');
[['2-3 dk', 120], ['2 dk', 120], ['90 sn', 90], ['60-90 sn', 60], ['60 sn', 60],
 ['tur arası 90 sn', 90], ['—', 0], ['', 0], ['1,5 dk', 90]].forEach(function (c) {
  test("'" + c[0] + "' → " + c[1], function () { eq(L.parseRest(c[0]), c[1]); });
});
test('programdaki tüm dinlenme metinleri çözümlenir', function () {
  Object.keys(P.sessions).forEach(function (k) {
    P.sessions[k].exercises.forEach(function (e) {
      if (e.type !== 'cardio' && !(L.parseRest(e.rest) > 0)) throw new Error(k + '/' + e.key + ': ' + e.rest);
    });
  });
});

console.log('İlerleme önerisi');
var squat = ex('altA', 'squat');            // 2 x 5-8, kg
var lat = ex('ustA', 'cable-lateral-raise'); // 3 x 12-20, lbs
var pull = ex('ustB', 'pullup');
test('kg: tüm setler üst sınırda → +2,5 kg', function () {
  eq(L.progressionHint(squat, [{ w: 130, r: 8 }, { w: 130, r: 9 }]), { kind: 'up', text: 'Ağırlığı artır (+2,5 kg)' });
});
test('lbs: tüm setler üst sınırda → bir kademe', function () {
  eq(L.progressionHint(lat, [{ w: 40, r: 20 }, { w: 40, r: 21 }, { w: 40, r: 20 }]).text, 'Ağırlığı artır (bir kademe)');
});
test('bir set aralıkta → öneri yok', function () {
  eq(L.progressionHint(squat, [{ w: 130, r: 8 }, { w: 130, r: 7 }]), null);
});
test('eksik set sayısı → artır önerisi yok', function () {
  eq(L.progressionHint(squat, [{ w: 130, r: 8 }]), null);
});
test('alt sınırın altında bir set → kademe geri', function () {
  eq(L.progressionHint(squat, [{ w: 140, r: 6 }, { w: 140, r: 4 }]).kind, 'down');
});
test('geri önerisi artırmaya baskın', function () {
  eq(L.progressionHint(lat, [{ w: 40, r: 25 }, { w: 40, r: 25 }, { w: 40, r: 10 }]).kind, 'down');
});
test('barfiks: iki sette de 8 üstü → ağırlık ekle', function () {
  eq(L.progressionHint(pull, [{ r: 9 }, { r: 10 }]).text, 'Ağırlık ekle');
});
test('barfiks: bir set 8 → öneri yok', function () {
  eq(L.progressionHint(pull, [{ r: 9 }, { r: 8 }]), null);
});
test('kardiyo ve maks → öneri yok', function () {
  eq(L.progressionHint(ex('altB', 'incline-walk'), [{ min: 30 }]), null);
  eq(L.progressionHint(ex('altB', 'captains-chair'), [{ r: 20 }, { r: 20 }]), null);
});
test('geçmiş yok → öneri yok', function () { eq(L.progressionHint(squat, null), null); });

console.log('Bonus hafta kuralı');
var lrB = ex('altB', 'cable-lateral-raise');
var bonusSat = [{ sessionKey: 'bonus', date: '2026-12-12', endedAt: 1 }];
test('aynı hafta Cumartesi bonus → Pazar lateral raise atla', function () {
  eq(L.shouldSkipExercise(lrB, 'altB', bonusSat, '2026-12-13'), true);
});
test('bonus yok → atlama yok', function () {
  eq(L.shouldSkipExercise(lrB, 'altB', [{ sessionKey: 'ustB', date: '2026-12-11' }], '2026-12-13'), false);
});
test('önceki haftanın bonusu sayılmaz', function () {
  eq(L.shouldSkipExercise(lrB, 'altB', [{ sessionKey: 'bonus', date: '2026-12-05' }], '2026-12-13'), false);
});
test('sonraki haftanın Pazartesisinde etkisi yok', function () {
  eq(L.bonusDoneThisWeek(bonusSat, '2026-12-14'), false);
});
test('yalnız Alt B lateral raise etkilenir', function () {
  eq(L.shouldSkipExercise(ex('ustA', 'cable-lateral-raise'), 'ustA', bonusSat, '2026-12-13'), false);
  eq(L.shouldSkipExercise(ex('altB', 'rdl'), 'altB', bonusSat, '2026-12-13'), false);
});

console.log('Son değerler ve esneme serisi');
test('lastSetsFor en son seansı (seanslar arası paylaşılan key) getirir', function () {
  var ss = [
    { sessionKey: 'ustA', date: '2026-12-07', endedAt: 100, entries: { 'cable-lateral-raise': [{ w: 40, r: 14 }] } },
    { sessionKey: 'ustB', date: '2026-12-11', endedAt: 200, entries: { 'cable-lateral-raise': [{ w: 45, r: 12 }] } }
  ];
  eq(L.lastSetsFor(ss, 'cable-lateral-raise').sets[0].w, 45);
  eq(L.lastSetsFor(ss, 'squat'), null);
});
test('formatSet', function () {
  eq(L.formatSet({ w: 120, r: 4 }, squat), '120x4');
  eq(L.formatSet({ w: 12.5, r: 10 }, squat), '12,5x10');
  eq(L.formatSet({ w: 0, r: 9 }, pull), '9');
  eq(L.formatSet({ w: 5, r: 7 }, pull), '7 (+5)');
});
test('esneme serisi: bugün tamam + dün tamam = 2', function () {
  var all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  eq(L.stretchStreak({ '2026-12-07': all, '2026-12-06': all, '2026-12-04': all }, '2026-12-07', 12), 2);
});
test('esneme serisi: bugün eksik, dün tamam = 1', function () {
  var all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  eq(L.stretchStreak({ '2026-12-07': [0, 1], '2026-12-06': all }, '2026-12-07', 12), 1);
});
test('parseNum virgülü kabul eder', function () {
  eq([L.parseNum('12,5'), L.parseNum(''), L.parseNum('x')], [12.5, null, null]);
});

console.log('Program verisi');
test('5 seans, 12 esneme', function () {
  eq(Object.keys(P.sessions).length, 5);
  eq(P.stretches.length, 12);
});
test('hareket sayıları vault tablolarıyla aynı (Üst B süperset 2 kayıt)', function () {
  eq([P.sessions.ustA.exercises.length, P.sessions.altA.exercises.length, P.sessions.ustB.exercises.length,
      P.sessions.altB.exercises.length, P.sessions.bonus.exercises.length], [9, 6, 10, 7, 7]);
});
test('aynı key farklı seanslarda aynı tipte', function () {
  var seen = {};
  Object.keys(P.sessions).forEach(function (k) {
    P.sessions[k].exercises.forEach(function (e) {
      if (seen[e.key] && seen[e.key] !== e.type + e.unit) throw new Error(e.key);
      seen[e.key] = e.type + e.unit;
    });
  });
});

console.log('Isınma verisi');
var WARM_COUNTS = { ustA: [9, 4], ustB: [9, 4], altA: [8, 5], altB: [6, 0], bonus: [3, 0] };
test('5 seansın her birinde ısınma var', function () {
  eq(Object.keys(P.sessions).filter(function (k) { return Array.isArray(P.warmups[k]); }).length, 5);
});
Object.keys(WARM_COUNTS).forEach(function (k) {
  test(k + ' ısınma: ' + WARM_COUNTS[k][0] + ' madde, ' + WARM_COUNTS[k][1] + ' rampa seti', function () {
    var list = P.warmups[k];
    var subs = list.reduce(function (n, it) { return n + (it.sub ? it.sub.length : 0); }, 0);
    eq([list.length, subs], WARM_COUNTS[k]);
  });
});
test('Üst A ve Üst B aynı ısınmayı kullanır', function () { eq(P.warmups.ustA, P.warmups.ustB); });

// Vault varsa ısınma maddeleri metin metin karşılaştırılır (vault bu repoda değil; yoksa atlanır).
var fs = require('fs');
var VAULT_MD = process.env.GLOWUP_VAULT_MD || '';
function parseVaultWarmups(md) {
  var lines = md.split(/\r?\n/), out = {}, cur = null, inSec = false;
  var map = [[/^Üst A ve Üst B/, ['ustA', 'ustB']], [/^Alt A/, ['altA']], [/^Alt B/, ['altB']], [/^Bonus/, ['bonus']]];
  lines.forEach(function (ln) {
    if (/^## /.test(ln)) { inSec = /^## Isınma protokolü/.test(ln); cur = null; return; }
    if (!inSec) return;
    var h = ln.match(/^### (.*)/);
    if (h) {
      cur = []; map.forEach(function (m) { if (m[0].test(h[1])) m[1].forEach(function (k) { out[k] = cur; }); });
      return;
    }
    if (!cur) return;
    var it = ln.match(/^\d+\.\s+(.*)$/);
    if (it) { cur.push({ text: it[1].trim() }); return; }
    var sb = ln.match(/^\s+-\s+(.*)$/);
    if (sb && cur.length) { var last = cur[cur.length - 1]; (last.sub || (last.sub = [])).push(sb[1].trim()); }
  });
  return out;
}
if (fs.existsSync(VAULT_MD)) {
  var vw = parseVaultWarmups(fs.readFileSync(VAULT_MD, 'utf8'));
  Object.keys(P.sessions).forEach(function (k) {
    test(k + ' ısınması vault ile birebir aynı', function () { eq(P.warmups[k], vw[k]); });
  });
} else {
  console.log('  --   vault bulunamadı, birebir karşılaştırma atlandı (' + VAULT_MD + ')');
}

console.log('\n' + passed + ' geçti, ' + failed + ' kaldı');
process.exit(failed ? 1 : 0);
