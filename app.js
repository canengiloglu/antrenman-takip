/* Antrenman takip — arayüz (v2, iOS yerel görünüm). Mantık logic.js'te, program verisi program.js'te.
 * Kayıt biçimi v1 ile aynı (anahtar 'glowup-tracker.v1'); v2 yalnız isteğe bağlı alanlar ekler:
 *   active.warmup / sessions[].warmup — işaretlenen ısınma maddeleri ('3', '7.2' gibi kimlikler).
 *   Isınma "Son:" değerlerine ve ilerleme önerisine karışmaz (yalnız entries okunur). */
(function () {
  'use strict';
  var P = window.PROGRAM, L = window.Logic;
  var STORE_KEY = 'glowup-tracker.v1';
  var $app = document.getElementById('app');
  var $timer = document.getElementById('timer');
  var $sheet = document.getElementById('sheet');
  var $nav = document.getElementById('nav');
  var $import = document.getElementById('importFile');

  // ---------- veri ----------
  function emptyData() {
    return { version: 1, sessions: [], active: null, stretch: { days: {} }, units: {}, timer: null };
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(STORE_KEY));
      if (d && Array.isArray(d.sessions)) {
        var e = emptyData();
        Object.keys(e).forEach(function (k) { if (d[k] === undefined) d[k] = e[k]; });
        return d;
      }
    } catch (err) { /* bozuk veri: boş başla */ }
    return emptyData();
  }
  var data = load();
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }

  var ui = { view: 'home', exKey: null, openHist: null, warmOpen: null };

  // ---------- ikonlar (satır içi SVG) ----------
  var ICON = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
    back: '<path d="M15 5.5L8.5 12l6.5 6.5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.6 2.8-5.6 4-8.8.3 2 1.4 3.3 2.6 4 0-2.6 1.5-5 3.4-7 .3 3.4 3 5.6 3 10.4 0 4.6-2.8 7.6-6.5 7.6z"/>',
    stretch: '<circle cx="12" cy="4.5" r="1.8"/><path d="M4 9.5l8 1.5 8-1.5M12 11v4.5M12 15.5L8.5 21M12 15.5l3.5 5.5"/>',
    dumbbell: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
    download: '<path d="M12 3.5V15M7.5 10.5L12 15l4.5-4.5M5 17v2.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V17"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'
  };
  function ic(name, cls) {
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + '</svg>';
  }
  var CHEV = ic('chev', 'chev');

  // ---------- yardımcılar ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function today() { return L.toDateStr(new Date()); }
  function fmtDate(s) {
    var p = s.split('-');
    return p[2] + '.' + p[1] + '.' + p[0] + ' ' + L.DAY_NAMES[L.dayOfWeek(s)];
  }
  var MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  function longDate(s) {
    var p = s.split('-');
    return L.DAY_NAMES[L.dayOfWeek(s)] + ', ' + (+p[2]) + ' ' + MONTHS[+p[1] - 1];
  }
  function unitOf(ex) { return ex.type === 'cardio' ? 'dk' : (data.units[ex.key] || ex.unit); }
  function repsText(ex) {
    if (ex.type === 'cardio') return ex.minutes[0] + '-' + ex.minutes[1] + ' dk';
    var r = Array.isArray(ex.reps) ? ex.reps[0] + '-' + ex.reps[1] : ex.reps;
    return (ex.superset ? ex.sets + ' tur × ' : ex.sets + ' × ') + r;
  }
  function findEx(key) {
    var keys = Object.keys(P.sessions);
    for (var i = 0; i < keys.length; i++) {
      var list = P.sessions[keys[i]].exercises;
      for (var j = 0; j < list.length; j++) if (list[j].key === key) return list[j];
    }
    return null;
  }
  function numStr(n) { return n == null || n === '' ? '' : String(n).replace('.', ','); }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast'; t.innerHTML = ic('check') + '<span>' + esc(msg) + '</span>';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }
  function setsLine(sets, ex) {
    return sets.map(function (s) { return L.formatSet(s, ex).replace('x', '×'); }).join(' · ');
  }

  // Sayfa içi onay — iOS action sheet (alert/confirm kullanılmaz).
  // buttons: [{ label, cls: 'strong'|'danger', action, cancel: true }]
  function ask(title, msgHtml, buttons) {
    var main = '', cancel = '';
    buttons.forEach(function (b, i) {
      var btn = '<button data-sheet="' + i + '" class="opt ' + (b.cancel ? 'cancel' : '') + ' ' + (b.cls || '') + '">' + esc(b.label) + '</button>';
      if (b.cancel) cancel += btn; else main += btn;
    });
    $sheet.innerHTML = '<div class="panel"><div class="box"><div class="msg"><h2>' + esc(title) + '</h2><p>' + msgHtml + '</p></div>' +
      main + '</div>' + cancel + '</div>';
    $sheet.classList.remove('hidden');
    $sheet.onclick = function (e) {
      if (e.target === $sheet) { closeSheet(); return; }
      var btn = e.target.closest('[data-sheet]');
      if (!btn) return;
      var b = buttons[+btn.getAttribute('data-sheet')];
      closeSheet();
      if (b.action) b.action();
    };
  }
  function closeSheet() { $sheet.classList.add('hidden'); $sheet.innerHTML = ''; }

  // ---------- ses ----------
  var audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { audioCtx = null; }
  }
  function beep() {
    if (!audioCtx) return;
    try {
      var t0 = audioCtx.currentTime;
      [0, 0.25, 0.5].forEach(function (off) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.18);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + off); o.stop(t0 + off + 0.2);
      });
    } catch (e) { /* ses yoksa görsel uyarı yeter */ }
    if (navigator.vibrate) { try { navigator.vibrate([200, 100, 200]); } catch (e) {} }
  }

  // ---------- dinlenme sayacı (zaman damgalı) ----------
  function startTimer(seconds, label) {
    if (!(seconds > 0)) return;
    data.timer = { endsAt: Date.now() + seconds * 1000, label: label, beeped: false };
    $timer.setAttribute('data-mode', '');
    save(); renderTimer();
  }
  function renderTimer() {
    var t = data.timer;
    if (!t) { $timer.classList.add('hidden'); $timer.innerHTML = ''; $timer.setAttribute('data-mode', ''); return; }
    var left = Math.ceil((t.endsAt - Date.now()) / 1000);
    $timer.classList.remove('hidden');
    if (left > 0) {
      if ($timer.getAttribute('data-mode') !== 'run') {
        $timer.classList.remove('done', 'pulse');
        $timer.innerHTML = '<div class="grow"><div class="lbl">Dinlenme · ' + esc(t.label) + '</div>' +
          '<div class="t">' + L.formatDuration(left) + '</div></div>' +
          '<button class="pill" data-act="timer-add">+30 sn</button><button class="pill" data-act="timer-skip">Atla</button>';
        $timer.setAttribute('data-mode', 'run');
      } else {
        $timer.querySelector('.t').textContent = L.formatDuration(left);
      }
    } else {
      if ($timer.getAttribute('data-mode') !== 'done') {
        $timer.classList.add('done');
        $timer.innerHTML = '<div class="grow"><div class="lbl">' + esc(t.label) + '</div><div class="t">Dinlenme bitti</div></div>' +
          '<button class="pill" data-act="timer-skip">Kapat</button>';
        $timer.setAttribute('data-mode', 'done');
      }
      if (!t.beeped) {
        t.beeped = true; save();
        // Geç fark edildiyse (ekran kilitliydi) eski bip çalınmaz, yalnız görsel uyarı
        if (Date.now() - t.endsAt < 5000) { beep(); $timer.classList.add('pulse'); }
      }
    }
  }
  $timer.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || !data.timer) return;
    if (b.getAttribute('data-act') === 'timer-add') {
      data.timer.endsAt = Math.max(data.timer.endsAt, Date.now()) + 30000;
      data.timer.beeped = false; save(); renderTimer();
    } else {
      data.timer = null; save(); renderTimer();
    }
  });

  // ---------- ısınma ----------
  function warmList(key) { return (P.warmups && P.warmups[key]) || []; }
  function warmItemDone(item, i, ids) {
    if (item.sub) {
      for (var j = 0; j < item.sub.length; j++) if (ids.indexOf((i + 1) + '.' + (j + 1)) < 0) return false;
      return true;
    }
    return ids.indexOf(String(i + 1)) >= 0;
  }
  function warmCount(key, ids) {
    var list = warmList(key), n = 0;
    list.forEach(function (it, i) { if (warmItemDone(it, i, ids || [])) n++; });
    return { done: n, total: list.length };
  }
  function toggleWarm(id) {
    var a = data.active, ids = a.warmup || (a.warmup = []);
    var list = warmList(a.sessionKey);
    var before = warmCount(a.sessionKey, ids);
    var parts = id.split('.'), i = +parts[0] - 1, item = list[i];
    if (!item) return;
    function set(x, on) {
      var p = ids.indexOf(x);
      if (on && p < 0) ids.push(x);
      if (!on && p >= 0) ids.splice(p, 1);
    }
    if (item.sub && parts.length === 1) {
      var allOn = warmItemDone(item, i, ids);
      item.sub.forEach(function (s, j) { set((i + 1) + '.' + (j + 1), !allOn); });
    } else {
      set(id, ids.indexOf(id) < 0);
    }
    save();
    var after = warmCount(a.sessionKey, ids);
    if (after.done === after.total && before.done < before.total) {
      ui.warmOpen = null; // otomatik kapanır
      toast('Isınma tamam');
    }
  }
  // "Genel: 3 dk ..." → kalın başlık + açıklama; metnin kendisi aynen gösterilir
  function warmText(text) {
    var k = text.indexOf(': ');
    if (k > 0 && k < 48) return '<b>' + esc(text.slice(0, k + 1)) + '</b> ' + esc(text.slice(k + 2));
    return esc(text);
  }
  function viewWarm(a) {
    var list = warmList(a.sessionKey);
    if (!list.length) return '';
    var ids = a.warmup || [], c = warmCount(a.sessionKey, ids);
    var complete = c.done === c.total;
    var open = ui.warmOpen === null ? !complete : ui.warmOpen;
    var h = '<div class="group warm' + (open ? ' open' : '') + (complete ? ' done' : '') + '">' +
      '<button class="cell head" data-warmtoggle aria-expanded="' + open + '">' +
      '<span class="ico-box">' + ic(complete ? 'check' : 'flame') + '</span>' +
      '<span class="grow"><span class="t1">' + (complete ? 'Isınma tamam' : 'Isınma') + '</span>' +
      (complete ? '' : '<span class="t2" style="display:block">~8-10 dk · dinamik</span>') + '</span>' +
      '<span class="count">' + c.done + '/' + c.total + '</span>' + CHEV + '</button>';
    if (!complete) h += '<div class="bar"><i style="width:' + Math.round(c.done / c.total * 100) + '%"></i></div>';
    if (open) {
      list.forEach(function (it, i) {
        var id = String(i + 1), on = warmItemDone(it, i, ids);
        h += '<button class="cell sep' + (on ? ' on' : '') + '" data-warm="' + id + '">' +
          '<span class="tick">' + ic('check') + '</span><span class="grow t1">' + warmText(it.text) + '</span></button>';
        (it.sub || []).forEach(function (s, j) {
          var sid = id + '.' + (j + 1), son = ids.indexOf(sid) >= 0;
          h += '<button class="cell subc sep in54' + (son ? ' on' : '') + '" data-warm="' + sid + '">' +
            '<span class="tick">' + ic('check') + '</span><span class="grow t1">' + esc(s) + '</span></button>';
        });
      });
      h += '<div class="warm-note sep">' + esc(P.warmupNote || '') + '</div>';
    }
    return h + '</div>';
  }

  // ---------- seans ----------
  function startSession(key) {
    var s = P.sessions[key];
    var entries = {};
    s.exercises.forEach(function (ex) {
      var last = L.lastSetsFor(data.sessions, ex.key);
      var arr = [];
      for (var i = 0; i < ex.sets; i++) {
        var src = last ? (last.sets[i] || last.sets[last.sets.length - 1]) : null;
        arr.push({
          w: src && src.w != null ? numStr(src.w) : '',
          r: src && src.r != null && ex.type !== 'max' ? numStr(src.r) : '',
          rir: '',
          min: src && src.min != null ? numStr(src.min) : '',
          done: false
        });
      }
      entries[ex.key] = arr;
    });
    data.active = { sessionKey: key, date: today(), startedAt: Date.now(), entries: entries, warmup: [] };
    ui.warmOpen = null;
    save();
    ui.view = 'session';
    render(); window.scrollTo(0, 0);
  }

  function requestStart(key) {
    if (data.active) {
      if (data.active.sessionKey === key) { ui.view = 'session'; render(); return; }
      var cur = P.sessions[data.active.sessionKey].name;
      ask('Yarım seans var', esc(cur) + ' (' + fmtDate(data.active.date) + ') bitirilmedi. ' +
        'Yeni seans başlarsa yarım seansın girişleri silinir.', [
        { label: 'Yarım seansa dön', cls: 'strong', action: function () { go('session'); } },
        { label: 'Sil, yenisini başlat', cls: 'danger', action: function () { startSession(key); } },
        { label: 'Vazgeç', cancel: true }
      ]);
      return;
    }
    startSession(key);
  }

  function finishSession() {
    var a = data.active; if (!a) return;
    var s = P.sessions[a.sessionKey];
    var entries = {}, count = 0;
    s.exercises.forEach(function (ex) {
      var done = (a.entries[ex.key] || []).filter(function (x) { return x.done; }).map(function (x) {
        if (ex.type === 'cardio') return { min: L.parseNum(x.min) };
        var o = { r: L.parseNum(x.r), u: unitOf(ex) };
        var w = L.parseNum(x.w); if (w != null) o.w = w;
        var rir = L.parseNum(x.rir); if (rir != null) o.rir = rir;
        return o;
      });
      if (done.length) { entries[ex.key] = done; count += done.length; }
    });
    var end = Date.now();
    var rec = {
      id: a.startedAt + '-' + a.sessionKey,
      sessionKey: a.sessionKey, name: s.name, date: a.date,
      startedAt: a.startedAt, endedAt: end,
      durationMin: Math.max(1, Math.round((end - a.startedAt) / 60000)),
      entries: entries
    };
    if (a.warmup && a.warmup.length) rec.warmup = a.warmup.slice();
    data.sessions.push(rec);
    data.active = null; data.timer = null;
    save(); renderTimer();
    ui.view = 'home'; render(); window.scrollTo(0, 0);
    toast('Seans kaydedildi · ' + count + ' set');
  }

  function sessionStats(key) {
    var ex = P.sessions[key].exercises, sets = 0;
    ex.forEach(function (e) { if (e.type !== 'cardio') sets += e.sets; });
    return { ex: ex.length, sets: sets };
  }
  function doneSetCount(a) {
    var n = 0;
    Object.keys(a.entries).forEach(function (k) { a.entries[k].forEach(function (x) { if (x.done) n++; }); });
    return n;
  }

  // ---------- görünümler ----------
  function largeTitle(title, eyebrow, sub) {
    return '<header class="lt">' + (eyebrow ? '<div class="eyebrow">' + esc(eyebrow) + '</div>' : '') +
      '<h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</header>';
  }
  function ring(frac) {
    var r = 14, c = 2 * Math.PI * r;
    return '<svg class="ring" viewBox="0 0 32 32" aria-hidden="true"><circle class="bg" cx="16" cy="16" r="' + r + '"/>' +
      '<circle class="fg" cx="16" cy="16" r="' + r + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' +
      (c * (1 - Math.min(1, frac))).toFixed(2) + '"/></svg>';
  }

  function viewHome() {
    var t = today();
    var auto = L.sessionForDate(t, P);
    var h = largeTitle('Bugün', longDate(t));
    var a = data.active;
    if (a) {
      var an = P.sessions[a.sessionKey].name;
      h += '<div class="group hero"><div class="cap live"><span class="dot"></span>Devam eden seans</div>' +
        '<div class="name">' + esc(an) + '</div>' +
        '<div class="stats"><div><b class="num" id="elapsed">' + L.formatDuration((Date.now() - a.startedAt) / 1000) + '</b>süre</div>' +
        '<div><b class="num">' + doneSetCount(a) + '</b>set tamam</div></div>' +
        '<button class="btn primary" data-act="resume">Devam et</button></div>';
    }
    if (!auto.rest) {
      var st = sessionStats(auto.key);
      var isActive = a && a.sessionKey === auto.key;
      if (!isActive) {
        h += '<div class="group hero"><div class="cap">Bugünün seansı</div>' +
          '<div class="name">' + esc(auto.label) + '</div>' +
          '<div class="focus">' + esc(P.sessions[auto.key].focus) + '</div>' +
          '<div class="stats"><div><b class="num">' + st.ex + '</b>hareket</div><div><b class="num">' + st.sets + '</b>set</div>' +
          '<div><b class="num">' + warmList(auto.key).length + '</b>ısınma</div></div>' +
          '<button class="btn primary" data-start="' + auto.key + '">Başla</button></div>';
      }
    } else {
      h += '<div class="group hero"><div class="cap">Bugün</div><div class="name">Dinlenme günü</div>' +
        '<div class="focus">Antrenman yok. Esneme rutini (~15 dk).</div>' +
        '<button class="btn primary" data-nav="stretch">Esnemeye başla</button></div>';
    }
    h += stretchSummary();
    h += '<div class="sec-h">Başka seans seç</div><div class="group">';
    Object.keys(P.sessions).forEach(function (k, i) {
      h += '<button class="cell' + (i ? ' sep' : '') + '" data-start="' + k + '"><span class="grow"><span class="t1" style="display:block">' +
        esc(P.sessions[k].name) + '</span><span class="t2" style="display:block">' + esc(P.sessions[k].focus) + '</span></span>' + CHEV + '</button>';
    });
    h += '</div>';
    if (L.bonusDoneThisWeek(data.sessions, t)) {
      h += '<div class="sec-f">Bu hafta bonus yapıldı: Pazar Alt B\'de lateral raise atlanır.</div>';
    }
    return h;
  }

  function stretchSummary() {
    var t = today(), done = (data.stretch.days[t] || []).length, total = P.stretches.length;
    var streak = L.stretchStreak(data.stretch.days, t, total);
    return '<div class="group"><button class="cell" data-nav="stretch">' + ring(done / total) +
      '<span class="grow"><span class="t1" style="display:block">Esneme</span><span class="t2" style="display:block">' +
      done + '/' + total + ' hareket · seri ' + streak + ' gün</span></span>' + CHEV + '</button></div>';
  }

  function setRow(ex, i, st) {
    var cls = 'set' + (st.done ? ' done' : '');
    var dk = ' data-ex="' + ex.key + '" data-i="' + i + '"';
    var check = '<button class="chk" data-check' + dk + ' aria-label="Set ' + (i + 1) + (st.done ? ' tamamlandı, geri al' : ' tamam') + '">' + ic('check') + '</button>';
    var n = '<span class="n num">' + (i + 1) + '</span>';
    if (ex.type === 'cardio') {
      return '<div class="' + cls + ' cardio">' + n +
        '<input inputmode="decimal" placeholder="dakika" aria-label="Dakika" value="' + esc(st.min) + '" data-f="min"' + dk + '>' + check + '</div>';
    }
    var rir = '<input class="rir" inputmode="decimal" placeholder="–" aria-label="RIR" value="' + esc(st.rir) + '" data-f="rir"' + dk + '>';
    var reps = '<input inputmode="numeric" pattern="[0-9]*" aria-label="Tekrar" placeholder="' + (ex.type === 'max' || ex.type === 'pullup' ? 'maks' : 'tekrar') +
      '" value="' + esc(st.r) + '" data-f="r"' + dk + '>';
    if (ex.type === 'max') {
      return '<div class="' + cls + ' reps-only">' + n + reps + rir + check + '</div>';
    }
    var w = '<input inputmode="decimal" aria-label="Ağırlık" placeholder="' + (ex.type === 'pullup' ? '+kg' : esc(unitOf(ex))) +
      '" value="' + esc(st.w) + '" data-f="w"' + dk + '>';
    return '<div class="' + cls + '">' + n + w + reps + rir + check + '</div>';
  }

  function colsRow(ex) {
    if (ex.type === 'cardio') return '<div class="cols cardio"><span>Set</span><span>Dakika</span><span></span></div>';
    if (ex.type === 'max') return '<div class="cols reps-only"><span>Set</span><span>Tekrar</span><span>RIR</span><span></span></div>';
    return '<div class="cols"><span>Set</span><span>' + (ex.type === 'pullup' ? 'Ek kg' : esc(unitOf(ex))) +
      '</span><span>Tekrar</span><span>RIR</span><span></span></div>';
  }

  function exBlock(ex, skip, sepCls) {
    var a = data.active;
    var last = L.lastSetsFor(data.sessions, ex.key);
    var hint = last ? L.progressionHint(ex, last.sets) : null;
    var meta = repsText(ex) + (ex.rest && ex.rest !== '—' ? ' · ' + ex.rest : '') + (ex.rir ? ' · RIR ' + ex.rir : '');
    var h = '<div class="ex' + (skip ? ' dim' : '') + (sepCls || '') + '"><div class="ex-head"><div class="grow"><div class="ex-name">' + esc(ex.name) + '</div>' +
      '<div class="ex-meta">' + esc(meta) + '</div></div>';
    if (ex.type === 'weight') {
      h += '<button class="unit" data-unit="' + ex.key + '" aria-label="Birimi değiştir (' + esc(unitOf(ex)) + ')"><span>' + esc(unitOf(ex)) + '</span></button>';
    }
    h += '</div>';
    if (ex.note) h += '<div class="ex-note">' + esc(ex.note) + '</div>';
    if (skip || hint) {
      h += '<div class="chips">';
      if (skip) h += '<span class="chip skip">Bu hafta atla · bonus yapıldı</span>';
      if (hint) h += '<span class="chip ' + (hint.kind === 'down' ? 'down' : 'up') + '">' + ic(hint.kind === 'down' ? 'down' : 'up') + esc(hint.text) + '</span>';
      h += '</div>';
    }
    if (last) {
      h += '<div class="last"><span class="grow">Son <b class="num">' + esc(setsLine(last.sets, ex)) + '</b></span>' +
        '<button data-exhist="' + ex.key + '">Geçmiş</button></div>';
    } else {
      h += '<div style="height:8px"></div>';
    }
    h += '<div class="sets">' + colsRow(ex);
    (a.entries[ex.key] || []).forEach(function (st, i) { h += setRow(ex, i, st); });
    return h + '</div></div>';
  }

  function viewSession() {
    var a = data.active;
    if (!a) { ui.view = 'home'; return viewHome(); }
    var s = P.sessions[a.sessionKey];
    var h = '<div class="navbar"><div class="side"><button class="back" data-act="home">' + ic('back') + 'Bugün</button></div>' +
      '<div class="mid"><b>' + esc(s.name) + '</b><span class="num" id="elapsed">' +
      L.formatDuration((Date.now() - a.startedAt) / 1000) + '</span></div>' +
      '<div class="side r"><button class="pill primary" data-act="finish">Bitir</button></div></div>';
    h += largeTitle(s.name, longDate(a.date), esc(s.focus));
    h += viewWarm(a);
    var done = {};
    s.exercises.forEach(function (ex) {
      if (done[ex.key]) return;
      if (ex.superset) {
        var group = s.exercises.filter(function (e) { return e.superset === ex.superset; });
        h += '<div class="group"><div class="ss-tag">Süperset <span>· ' + group.length + ' hareket art arda, sonra dinlen</span></div>';
        group.forEach(function (g, i) { done[g.key] = true; h += exBlock(g, false, i ? ' sep' : ''); });
        h += '</div>';
      } else {
        done[ex.key] = true;
        var skip = L.shouldSkipExercise(ex, a.sessionKey, data.sessions, a.date);
        h += '<div class="group">' + exBlock(ex, skip) + '</div>';
      }
    });
    h += '<div class="group" style="margin-top:32px"><button class="cell danger" data-act="discard">Seansı sil (kaydetme)</button></div>';
    return h;
  }

  function viewStretch() {
    var t = today(), on = data.stretch.days[t] || [], total = P.stretches.length;
    var streak = L.stretchStreak(data.stretch.days, t, total);
    var h = largeTitle('Esneme', longDate(t));
    h += '<div class="group"><div class="prog"><div class="grow"><div class="big num">' + on.length + '/' + total + ' <span>tamam</span></div>' +
      '<div class="bar"><i style="width:' + Math.round(on.length / total * 100) + '%"></i></div></div>' +
      '<div class="streak"><b class="num">' + streak + '</b>gün seri</div></div></div>';
    h += '<div class="sec-h">Rutin · ~15 dk</div><div class="group">';
    P.stretches.forEach(function (s, i) {
      var isOn = on.indexOf(i) >= 0;
      h += '<button class="cell' + (i ? ' sep in54' : '') + (isOn ? ' on' : '') + '" data-stretch="' + i + '">' +
        '<span class="tick numd">' + (isOn ? ic('check') : (i + 1)) + '</span><span class="grow"><span class="t1" style="display:block"><b>' + esc(s.name) + '</b></span>' +
        '<span class="t2" style="display:block">' + esc(s.dose) + ' · ' + esc(s.target) + '</span></span></button>';
    });
    h += '</div><div class="sec-f">' + P.stretchRules.map(esc).join('<br>') + '</div>';
    return h;
  }

  function viewHistory() {
    var list = data.sessions.slice().sort(function (a, b) { return b.endedAt - a.endedAt; });
    var h = largeTitle('Geçmiş', list.length ? list.length + ' seans' : '');
    if (!list.length) return h + '<div class="empty">' + ic('clock') + 'Henüz tamamlanan seans yok.<br>Bitirdiğin seanslar burada görünür.</div>';
    h += '<div class="group">';
    list.forEach(function (s, idx) {
      var keys = Object.keys(s.entries || {});
      var open = ui.openHist === s.id;
      var wc = s.warmup && s.warmup.length ? warmCount(s.sessionKey, s.warmup) : null;
      h += '<button class="cell hist' + (idx ? ' sep' : '') + (open ? ' open' : '') + '" data-hist="' + esc(s.id) + '" aria-expanded="' + open + '">' +
        '<span class="grow"><span class="t1" style="display:block">' + esc(s.name) + '</span>' +
        '<span class="t2" style="display:block">' + esc(fmtDate(s.date)) + ' · ' + s.durationMin + ' dk · ' + keys.length + ' hareket' +
        (wc ? ' · <span class="mini">' + ic('check') + 'ısınma ' + wc.done + '/' + wc.total + '</span>' : '') + '</span></span>' + CHEV + '</button>';
      if (open) {
        keys.forEach(function (k) {
          var ex = findEx(k) || { key: k, name: k, type: 'weight' };
          h += '<button class="cell hist-sub sep" data-exhist="' + esc(k) + '"><span class="grow"><span class="t1" style="display:block">' + esc(ex.name) +
            '</span><span class="t2 num" style="display:block">' + esc(s.entries[k].map(function (x) {
              return L.formatSet(x, ex).replace('x', '×') + (x.u && ex.type === 'weight' ? ' ' + x.u : '');
            }).join(' · ')) + '</span></span>' + CHEV + '</button>';
        });
      }
    });
    return h + '</div>';
  }

  var BACK_LABEL = { history: 'Geçmiş', session: 'Seans', home: 'Bugün' };
  function viewExercise() {
    var ex = findEx(ui.exKey) || { key: ui.exKey, name: ui.exKey, type: 'weight' };
    var hist = L.historyFor(data.sessions, ui.exKey);
    var h = '<div class="navbar"><div class="side"><button class="back" data-back>' + ic('back') + esc(BACK_LABEL[prevBackView] || 'Geri') +
      '</button></div><div class="mid"></div><div class="side r"></div></div>';
    h += largeTitle(ex.name, 'Hareket geçmişi', hist.length ? hist.length + ' kayıt' : '');
    if (!hist.length) return h + '<div class="empty">' + ic('dumbbell') + 'Bu hareket için kayıt yok.</div>';
    h += '<div class="group">';
    hist.forEach(function (x, i) {
      var p = x.date.split('-');
      h += '<div class="cell hrow' + (i ? ' sep' : '') + '"><span class="date num">' + p[2] + '.' + p[1] + '.' + p[0] +
        '<span>' + L.DAY_NAMES[L.dayOfWeek(x.date)] + '</span></span><span class="sets-t num">' + esc(x.sets.map(function (s) {
          return L.formatSet(s, ex).replace('x', '×') + (s.u && ex.type === 'weight' ? ' ' + s.u : '') + (s.rir != null ? ' @' + numStr(s.rir) : '');
        }).join(' · ')) + '</span></div>';
    });
    return h + '</div>';
  }

  function viewBackup() {
    var h = largeTitle('Yedek');
    h += '<div class="sec-h">Bu cihazda</div><div class="group">' +
      '<div class="cell"><span class="grow t1">Seans</span><span class="val num">' + data.sessions.length + '</span></div>' +
      '<div class="cell sep"><span class="grow t1">Esneme günü</span><span class="val num">' + Object.keys(data.stretch.days).length + '</span></div></div>' +
      '<div class="sec-f">Tüm veri yalnız bu cihazda (tarayıcı deposu). Uygulama silinirse ya da Safari verisi temizlenirse kayıtlar gider; düzenli dışa aktar.</div>';
    h += '<div class="sec-h">Yedekleme</div><div class="group">' +
      '<button class="cell action" data-act="export"><span class="ico-box">' + ic('share') + '</span><span class="grow t1">Dışa aktar (JSON)</span></button>' +
      '<button class="cell action sep in58" data-act="import"><span class="ico-box">' + ic('download') + '</span><span class="grow t1">İçe aktar…</span></button></div>' +
      '<div class="sec-f">İçe aktarma, onaydan sonra bu cihazdaki verinin tamamen yerini alır.</div>';
    h += '<div class="sec-f" style="padding-top:24px;text-align:center">Program ' + esc(P.version) + '</div>';
    return h;
  }

  var prevBackView = 'history';
  function render() {
    var v = ui.view, h;
    if (v === 'session') h = viewSession();
    else if (v === 'stretch') h = viewStretch();
    else if (v === 'history') h = viewHistory();
    else if (v === 'exercise') h = viewExercise();
    else if (v === 'backup') h = viewBackup();
    else h = viewHome();
    $app.innerHTML = h;
    var navKey = ui.view === 'session' ? 'home' : (ui.view === 'exercise' ? (prevBackView === 'history' ? 'history' : 'home') : ui.view);
    Array.prototype.forEach.call($nav.querySelectorAll('[data-nav]'), function (b) {
      var on = b.getAttribute('data-nav') === navKey;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }
  function go(view) { ui.view = view; render(); window.scrollTo(0, 0); }

  // ---------- olaylar ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || $sheet.contains(t) || $timer.contains(t)) return;
    var y = window.scrollY;

    if (t.hasAttribute('data-nav')) {
      var nv = t.getAttribute('data-nav');
      // Sekme çubuğundan "Bugün": yarım seans varsa doğrudan seansa (v1 davranışı); ana ekrandayken ana ekran kalır
      if (nv === 'home' && data.active && $nav.contains(t) && ui.view !== 'home') nv = 'session';
      return go(nv);
    }
    if (t.hasAttribute('data-start')) { unlockAudio(); return requestStart(t.getAttribute('data-start')); }
    if (t.hasAttribute('data-warmtoggle')) {
      var c = warmCount(data.active.sessionKey, data.active.warmup || []);
      var isOpen = ui.warmOpen === null ? c.done < c.total : ui.warmOpen;
      ui.warmOpen = !isOpen; render(); window.scrollTo(0, y); return;
    }
    if (t.hasAttribute('data-warm')) {
      toggleWarm(t.getAttribute('data-warm')); render(); window.scrollTo(0, y); return;
    }
    if (t.hasAttribute('data-check')) {
      unlockAudio();
      var key = t.getAttribute('data-ex'), i = +t.getAttribute('data-i');
      var st = data.active.entries[key][i];
      st.done = !st.done;
      save();
      if (st.done) {
        var s = P.sessions[data.active.sessionKey];
        var ex = s.exercises.filter(function (x) { return x.key === key; })[0];
        var startRest = true;
        if (ex.superset) {
          var grp = s.exercises.filter(function (x) { return x.superset === ex.superset; });
          startRest = grp[grp.length - 1].key === key; // tur sonu
        }
        if (startRest && ex.type !== 'cardio') startTimer(L.parseRest(ex.rest), ex.superset ? 'Süperset turu' : ex.name);
      }
      render(); window.scrollTo(0, y);
      return;
    }
    if (t.hasAttribute('data-unit')) {
      var uk = t.getAttribute('data-unit'), uex = findEx(uk);
      data.units[uk] = unitOf(uex) === 'kg' ? 'lbs' : 'kg';
      save(); render(); window.scrollTo(0, y); return;
    }
    if (t.hasAttribute('data-exhist')) {
      prevBackView = ui.view; ui.exKey = t.getAttribute('data-exhist'); return go('exercise');
    }
    if (t.hasAttribute('data-back')) return go(prevBackView === 'exercise' ? 'history' : prevBackView);
    if (t.hasAttribute('data-hist')) {
      var id = t.getAttribute('data-hist');
      ui.openHist = ui.openHist === id ? null : id; render(); window.scrollTo(0, y); return;
    }
    if (t.hasAttribute('data-stretch')) {
      var d = today(), idx = +t.getAttribute('data-stretch');
      var arr = data.stretch.days[d] || (data.stretch.days[d] = []);
      var p = arr.indexOf(idx);
      if (p >= 0) arr.splice(p, 1); else arr.push(idx);
      save(); render(); window.scrollTo(0, y);
      if (arr.length === P.stretches.length && p < 0) toast('Esneme tamam');
      return;
    }
    var act = t.getAttribute('data-act');
    if (act === 'resume') return go('session');
    if (act === 'home') return go('home');
    if (act === 'finish') {
      var cnt = doneSetCount(data.active);
      return ask('Seansı bitir?', '<b>' + cnt + ' işaretli set</b> kaydedilecek. İşaretlenmemiş setler kaydedilmez.', [
        { label: 'Bitir ve kaydet', cls: 'strong', action: finishSession },
        { label: 'Vazgeç', cancel: true }
      ]);
    }
    if (act === 'discard') {
      return ask('Seans silinsin mi?', 'Bu seansın girişleri kaydedilmeden silinir.', [
        { label: 'Seansı sil', cls: 'danger', action: function () {
          data.active = null; data.timer = null; save(); renderTimer(); go('home');
        } },
        { label: 'Vazgeç', cancel: true }
      ]);
    }
    if (act === 'export') return exportData();
    if (act === 'import') { $import.value = ''; $import.click(); return; }
  });

  // Girişler: her tuşta kaydet (yarım seans kaybolmaz), yeniden çizme yok (odak korunur)
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el.hasAttribute || !el.hasAttribute('data-f') || !data.active) return;
    var st = data.active.entries[el.getAttribute('data-ex')][+el.getAttribute('data-i')];
    st[el.getAttribute('data-f')] = el.value;
    save();
  });
  // Ağırlık değişince aynı hareketin sonraki işaretlenmemiş setlerine taşı
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el.hasAttribute || el.getAttribute('data-f') !== 'w' || !data.active) return;
    var arr = data.active.entries[el.getAttribute('data-ex')], i = +el.getAttribute('data-i');
    for (var j = i + 1; j < arr.length; j++) {
      if (!arr[j].done) {
        arr[j].w = el.value;
        var inp = $app.querySelector('input[data-f="w"][data-ex="' + el.getAttribute('data-ex') + '"][data-i="' + j + '"]');
        if (inp) inp.value = el.value;
      }
    }
    save();
  });

  // ---------- yedek ----------
  function exportData() {
    var payload = { app: 'glow-up-tracker', exportedAt: new Date().toISOString(), program: P.version, data: data };
    var json = JSON.stringify(payload, null, 2);
    var name = 'antrenman-yedek-' + today() + '.json';
    var blob = new Blob([json], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(function () { toast('Yedek paylaşıldı'); })
        .catch(function (err) { if (err && err.name !== 'AbortError') download(blob, name); });
      return;
    }
    download(blob, name);
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('Yedek indirildi');
  }
  $import.addEventListener('change', function () {
    var f = $import.files && $import.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var obj, err;
      try { obj = JSON.parse(r.result); err = L.validateBackup(obj); } catch (e) { err = 'JSON okunamadı'; }
      if (err) {
        return ask('İçe aktarılamadı', esc(err), [{ label: 'Tamam', cancel: true }]);
      }
      var d = obj.data;
      ask('Yedek içe aktarılsın mı?', 'Yedekte ' + d.sessions.length + ' seans var (' +
        esc((obj.exportedAt || '').slice(0, 10)) + '). <b>Bu cihazdaki mevcut veri tamamen değiştirilecek</b> ' +
        '(şu an ' + data.sessions.length + ' seans).', [
        { label: 'İçe aktar', cls: 'strong', action: function () {
          var e2 = emptyData();
          Object.keys(e2).forEach(function (k) { if (d[k] === undefined) d[k] = e2[k]; });
          data = d; save(); renderTimer(); go('home'); toast('Yedek yüklendi');
        } },
        { label: 'Vazgeç', cancel: true }
      ]);
    };
    r.readAsText(f);
  });

  // ---------- döngü ----------
  setInterval(function () {
    if (data.timer) renderTimer();
    var el = document.getElementById('elapsed');
    if (el && data.active) el.textContent = L.formatDuration((Date.now() - data.active.startedAt) / 1000);
  }, 250);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      renderTimer();
      // Gün değiştiyse ana ekran/esneme yeniden hesaplansın
      if (ui.view !== 'session' && !document.activeElement.matches('input')) render();
    }
  });

  if (data.active) ui.view = 'session';
  render(); renderTimer();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
})();
