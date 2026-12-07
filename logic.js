/*
 * Saf mantık fonksiyonları — DOM ve localStorage kullanmaz; node ile test edilir.
 * Tarihler 'YYYY-MM-DD' (yerel gün) metinleriyle taşınır.
 */
(function (root) {
  var DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Date nesnesinden yerel 'YYYY-MM-DD'
  function toDateStr(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // 'YYYY-MM-DD' → UTC gece yarısı ms (gün aritmetiği için; yaz saatinden etkilenmez)
  function dayMs(s) {
    var p = s.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  }

  function addDays(s, n) {
    var d = new Date(dayMs(s) + n * 86400000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function dayOfWeek(s) { return new Date(dayMs(s)).getUTCDay(); }

  // Haftanın başlangıcı: Pazartesi (Pzt..Paz aynı hafta; bonus Cmt ile Alt B Pazar aynı haftada)
  function weekStart(s) {
    var dow = dayOfWeek(s);
    var back = dow === 0 ? 6 : dow - 1;
    return addDays(s, -back);
  }

  // 1. Gün seçimi: { key: seans anahtarı | null, rest: bool, label }
  function sessionForDate(s, program) {
    var dow = dayOfWeek(s);
    var key = program.schedule[dow];
    if (key === undefined) key = null;
    return {
      dow: dow,
      dayName: DAY_NAMES[dow],
      key: key,
      rest: key === null,
      label: key === null ? 'Dinlenme — esneme' : program.sessions[key].name
    };
  }

  // 3. Dinlenme süresi çözümleme: aralıkta alt değer; saniye döner, yoksa 0.
  //   '2-3 dk' → 120, '2 dk' → 120, '60-90 sn' → 60, 'tur arası 90 sn' → 90, '—' → 0
  function parseRest(text) {
    if (!text) return 0;
    var t = String(text).toLowerCase().replace(',', '.');
    var m = t.match(/(\d+(?:\.\d+)?)\s*(?:[-–]\s*\d+(?:\.\d+)?)?\s*(dk|dakika|sn|saniye|s\b|min)/);
    if (!m) return 0;
    var n = parseFloat(m[1]);
    var unit = m[2];
    if (unit === 'dk' || unit === 'dakika' || unit === 'min') return Math.round(n * 60);
    return Math.round(n);
  }

  // 4. İlerleme önerisi. lastSets: son seansın tamamlanan setleri [{w, r}]
  //   döner: null | { kind: 'up'|'down'|'addweight', text }
  function progressionHint(ex, lastSets) {
    if (!lastSets || !lastSets.length) return null;
    var reps = lastSets.map(function (s) { return Number(s.r); }).filter(function (r) { return !isNaN(r); });
    if (!reps.length) return null;

    if (ex.type === 'pullup') {
      var need = ex.sets || 2;
      if (reps.length >= need && reps.every(function (r) { return r > 8; })) {
        return { kind: 'addweight', text: 'Ağırlık ekle' };
      }
      return null;
    }
    if (ex.type !== 'weight' || !Array.isArray(ex.reps)) return null;

    var lo = ex.reps[0], hi = ex.reps[1];
    if (reps.some(function (r) { return r < lo; })) {
      return { kind: 'down', text: 'Bir kademe geri düşünebilirsin' };
    }
    if (reps.length >= ex.sets && reps.every(function (r) { return r >= hi; })) {
      return {
        kind: 'up',
        text: ex.unit === 'kg' ? 'Ağırlığı artır (+2,5 kg)' : 'Ağırlığı artır (bir kademe)'
      };
    }
    return null;
  }

  // 5. Bonus hafta kuralı: aynı hafta (Pzt başlangıçlı) içinde, bugünden önce ya da bugün
  //   tamamlanmış bir bonus seansı varsa true.
  function bonusDoneThisWeek(sessions, today) {
    var ws = weekStart(today);
    return (sessions || []).some(function (s) {
      return s.sessionKey === 'bonus' && s.date >= ws && s.date <= today && weekStart(s.date) === ws;
    });
  }

  function shouldSkipExercise(ex, sessionKey, sessions, today) {
    return !!(ex.skipOnBonusWeek && sessionKey === 'altB' && bonusDoneThisWeek(sessions, today));
  }

  // Bir hareketin (key) en son tamamlanmış seanstaki setleri
  function lastSetsFor(sessions, exKey) {
    var list = (sessions || []).slice().sort(function (a, b) {
      return (b.endedAt || 0) - (a.endedAt || 0);
    });
    for (var i = 0; i < list.length; i++) {
      var sets = (list[i].entries || {})[exKey];
      if (sets && sets.length) return { date: list[i].date, sets: sets };
    }
    return null;
  }

  // Bir hareketin tüm geçmişi (yeniden eskiye)
  function historyFor(sessions, exKey) {
    return (sessions || []).filter(function (s) {
      return s.entries && s.entries[exKey] && s.entries[exKey].length;
    }).sort(function (a, b) { return (b.endedAt || 0) - (a.endedAt || 0); })
      .map(function (s) { return { date: s.date, sessionKey: s.sessionKey, sets: s.entries[exKey] }; });
  }

  function formatSet(set, ex) {
    if (!set) return '';
    if (ex && ex.type === 'cardio') return (set.min != null ? set.min : '?') + ' dk';
    if (ex && ex.type === 'max') return (set.r != null ? set.r : '?') + ' tekrar';
    if (ex && ex.type === 'pullup') {
      var add = Number(set.w) > 0 ? ' (+' + fmtNum(set.w) + ')' : '';
      return (set.r != null ? set.r : '?') + add;
    }
    return fmtNum(set.w) + 'x' + (set.r != null ? set.r : '?');
  }

  function fmtNum(n) {
    if (n === '' || n == null || isNaN(Number(n))) return '?';
    return String(Number(n)).replace('.', ',');
  }

  // 6. Esneme serisi: tüm hareketleri yapılmış art arda günler.
  //   Bugün tamamsa bugünden, değilse dünden geriye sayar.
  function stretchStreak(days, today, total) {
    function complete(d) { return days && days[d] && days[d].length >= total; }
    var cur = complete(today) ? today : addDays(today, -1);
    var n = 0;
    while (complete(cur)) { n++; cur = addDays(cur, -1); }
    return n;
  }

  // Kullanıcının girdiği metin sayıyı ("12,5") sayıya çevirir; boşsa null
  function parseNum(v) {
    if (v === null || v === undefined) return null;
    var s = String(v).trim().replace(',', '.');
    if (s === '') return null;
    var n = Number(s);
    return isNaN(n) ? null : n;
  }

  function formatDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + pad(s);
  }

  // İçe aktarılan JSON'un şeklini denetler
  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') return 'Geçersiz dosya';
    if (obj.app !== 'glow-up-tracker') return 'Bu dosya bu uygulamanın yedeği değil';
    if (!obj.data || !Array.isArray(obj.data.sessions)) return 'Yedekte seans listesi yok';
    return null;
  }

  var api = {
    DAY_NAMES: DAY_NAMES,
    toDateStr: toDateStr,
    addDays: addDays,
    dayOfWeek: dayOfWeek,
    weekStart: weekStart,
    sessionForDate: sessionForDate,
    parseRest: parseRest,
    progressionHint: progressionHint,
    bonusDoneThisWeek: bonusDoneThisWeek,
    shouldSkipExercise: shouldSkipExercise,
    lastSetsFor: lastSetsFor,
    historyFor: historyFor,
    formatSet: formatSet,
    fmtNum: fmtNum,
    stretchStreak: stretchStreak,
    parseNum: parseNum,
    formatDuration: formatDuration,
    validateBackup: validateBackup
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(this);
