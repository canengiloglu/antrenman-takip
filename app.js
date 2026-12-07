/* Antrenman takip — arayüz. Mantık logic.js'te, program verisi program.js'te. */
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

  var ui = { view: 'home', exKey: null, openHist: null };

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
  function unitOf(ex) { return ex.type === 'cardio' ? 'dk' : (data.units[ex.key] || ex.unit); }
  function repsText(ex) {
    if (ex.type === 'cardio') return ex.minutes[0] + '-' + ex.minutes[1] + ' dk';
    var r = Array.isArray(ex.reps) ? ex.reps[0] + '-' + ex.reps[1] : ex.reps;
    return (ex.superset ? ex.sets + ' tur x ' : ex.sets + ' x ') + r;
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
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }

  // Sayfa içi onay (alert/confirm kullanılmaz)
  function ask(html, buttons) {
    $sheet.innerHTML = '<div class="panel">' + html + '<div class="row">' +
      buttons.map(function (b, i) {
        return '<button data-sheet="' + i + '" class="' + (b.cls || '') + '">' + esc(b.label) + '</button>';
      }).join('') + '</div></div>';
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
    if (!t) { $timer.classList.add('hidden'); $timer.innerHTML = ''; return; }
    var left = Math.ceil((t.endsAt - Date.now()) / 1000);
    $timer.classList.remove('hidden');
    if (left > 0) {
      $timer.classList.remove('done');
      var html = '<div class="grow" style="flex:1"><div class="lbl">Dinlenme · ' + esc(t.label) + '</div>' +
        '<div class="t">' + L.formatDuration(left) + '</div></div>' +
        '<button data-act="timer-add">+30 sn</button><button data-act="timer-skip">Atla</button>';
      if ($timer.getAttribute('data-mode') !== 'run') {
        $timer.innerHTML = html; $timer.setAttribute('data-mode', 'run');
      } else {
        $timer.querySelector('.t').textContent = L.formatDuration(left);
      }
    } else {
      if ($timer.getAttribute('data-mode') !== 'done') {
        $timer.classList.add('done');
        $timer.innerHTML = '<div style="flex:1"><div class="lbl">' + esc(t.label) + '</div><div class="t">Dinlenme bitti</div></div>' +
          '<button data-act="timer-skip">Kapat</button>';
        $timer.setAttribute('data-mode', 'done');
      }
      if (!t.beeped) {
        t.beeped = true; save();
        // Geç fark edildiyse (ekran kilitliydi) eski bip çalınmaz, yalnız görsel uyarı
        if (Date.now() - t.endsAt < 5000) beep();
      }
    }
  }
  $timer.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || !data.timer) return;
    if (b.getAttribute('data-act') === 'timer-add') {
      data.timer.endsAt += 30000; save(); renderTimer();
    } else {
      data.timer = null; save(); $timer.setAttribute('data-mode', ''); renderTimer();
    }
  });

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
    data.active = { sessionKey: key, date: today(), startedAt: Date.now(), entries: entries };
    save();
    ui.view = 'session';
    render(); window.scrollTo(0, 0);
  }

  function requestStart(key) {
    if (data.active) {
      if (data.active.sessionKey === key) { ui.view = 'session'; render(); return; }
      var cur = P.sessions[data.active.sessionKey].name;
      ask('<h2>Yarım seans var</h2><p>' + esc(cur) + ' (' + fmtDate(data.active.date) + ') bitirilmedi. ' +
        'Yeni seans başlarsa yarım seansın girişleri silinir.</p>', [
        { label: 'Yarım seansa dön', cls: 'btn-primary', action: function () { ui.view = 'session'; render(); } },
        { label: 'Sil, yenisini başlat', cls: 'btn-danger', action: function () { startSession(key); } }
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
    data.sessions.push({
      id: a.startedAt + '-' + a.sessionKey,
      sessionKey: a.sessionKey, name: s.name, date: a.date,
      startedAt: a.startedAt, endedAt: end,
      durationMin: Math.max(1, Math.round((end - a.startedAt) / 60000)),
      entries: entries
    });
    data.active = null; data.timer = null;
    save(); renderTimer();
    ui.view = 'home'; render(); window.scrollTo(0, 0);
    toast('Seans kaydedildi · ' + count + ' set');
  }

  // ---------- görünümler ----------
  function viewHome() {
    var t = today();
    var auto = L.sessionForDate(t, P);
    var h = '<p class="muted">' + esc(fmtDate(t)) + '</p>';
    if (data.active) {
      var an = P.sessions[data.active.sessionKey].name;
      h += '<div class="card"><p class="muted small">Yarım seans</p><div class="today-label">' + esc(an) + '</div>' +
        '<button class="btn-primary btn-block btn-big" data-act="resume">Devam et</button></div>';
    }
    h += '<div class="card"><p class="muted small">Bugünün seansı</p>' +
      '<div class="today-label">' + esc(auto.label) + '</div>';
    if (!auto.rest) {
      h += '<p class="muted small">' + esc(P.sessions[auto.key].focus) + '</p>';
      if (!data.active || data.active.sessionKey !== auto.key) {
        h += '<button class="btn-primary btn-block btn-big" data-start="' + auto.key + '">Başla</button>';
      }
    } else {
      h += '<p class="muted small">Antrenman yok. Esneme rutini (~15 dk).</p>';
    }
    h += '</div>';
    h += stretchSummary();
    h += '<h2>Başka seans seç</h2><div class="grid2">';
    Object.keys(P.sessions).forEach(function (k) {
      h += '<button data-start="' + k + '">' + esc(P.sessions[k].name) + '</button>';
    });
    h += '</div>';
    if (L.bonusDoneThisWeek(data.sessions, t)) {
      h += '<p class="muted small">Bu hafta bonus yapıldı: Pazar Alt B\'de lateral raise atlanır.</p>';
    }
    return h;
  }

  function stretchSummary() {
    var t = today(), done = (data.stretch.days[t] || []).length, total = P.stretches.length;
    var streak = L.stretchStreak(data.stretch.days, t, total);
    return '<button class="card btn-block" style="text-align:left" data-nav="stretch">' +
      '<div class="row"><div class="grow"><b>Esneme</b> <span class="muted">' + done + '/' + total + '</span></div>' +
      '<div class="muted small">Seri: ' + streak + ' gün</div></div>' +
      '<div class="progress"><i style="width:' + Math.round(done / total * 100) + '%"></i></div></button>';
  }

  function setRow(ex, i, st) {
    var cls = 'set' + (st.done ? ' done' : '');
    var dk = ' data-ex="' + ex.key + '" data-i="' + i + '"';
    var check = '<button class="check" data-check' + dk + ' aria-label="Set ' + (i + 1) + ' tamam">✓</button>';
    if (ex.type === 'cardio') {
      return '<div class="' + cls + ' cardio"><span class="n">' + (i + 1) + '</span>' +
        '<input inputmode="decimal" placeholder="dk" value="' + esc(st.min) + '" data-f="min"' + dk + '>' + check + '</div>';
    }
    var rir = '<input class="rir" inputmode="decimal" placeholder="RIR" value="' + esc(st.rir) + '" data-f="rir"' + dk + '>';
    var reps = '<input inputmode="numeric" pattern="[0-9]*" placeholder="' + (ex.type === 'max' || ex.type === 'pullup' ? 'maks' : 'tekrar') +
      '" value="' + esc(st.r) + '" data-f="r"' + dk + '>';
    if (ex.type === 'max') {
      return '<div class="' + cls + ' reps-only"><span class="n">' + (i + 1) + '</span>' + reps + rir + check + '</div>';
    }
    var w = '<input inputmode="decimal" placeholder="' + (ex.type === 'pullup' ? '+kg' : esc(unitOf(ex))) +
      '" value="' + esc(st.w) + '" data-f="w"' + dk + '>';
    return '<div class="' + cls + '"><span class="n">' + (i + 1) + '</span>' + w + '<span class="x">x</span>' + reps + rir + check + '</div>';
  }

  function labelsRow(ex) {
    if (ex.type === 'cardio') return '';
    if (ex.type === 'max') return '<div class="labels reps-only"><span></span><span>tekrar</span><span>RIR</span><span></span></div>';
    return '<div class="labels"><span></span><span>' + (ex.type === 'pullup' ? 'ek ağırlık' : esc(unitOf(ex))) +
      '</span><span></span><span>tekrar</span><span>RIR</span><span></span></div>';
  }

  function exBlock(ex, skip) {
    var a = data.active;
    var last = L.lastSetsFor(data.sessions, ex.key);
    var hint = last ? L.progressionHint(ex, last.sets) : null;
    var meta = repsText(ex) + (ex.rest && ex.rest !== '—' ? ' · ' + ex.rest : '') + (ex.rir ? ' · RIR ' + ex.rir : '');
    var h = '<div class="ex-head"><div><div class="ex-name">' + esc(ex.name) + '</div>' +
      '<div class="ex-meta">' + esc(meta) + '</div></div>';
    if (ex.type === 'weight') {
      h += '<button class="unit" data-unit="' + ex.key + '" aria-label="Birimi değiştir">' + esc(unitOf(ex)) + '</button>';
    }
    h += '</div>';
    if (ex.note) h += '<div class="ex-note">' + esc(ex.note) + '</div>';
    if (skip) h += '<span class="badge skip">Bu hafta atla (bonus yapıldı)</span>';
    if (hint) h += '<span class="badge ' + (hint.kind === 'down' ? 'down' : 'up') + '">' + esc(hint.text) + '</span>';
    if (last) {
      h += '<div class="last">Son: ' + esc(last.sets.map(function (s) { return L.formatSet(s, ex); }).join(' · ')) +
        ' <button class="link" data-exhist="' + ex.key + '">geçmiş</button></div>';
    }
    h += labelsRow(ex);
    (a.entries[ex.key] || []).forEach(function (st, i) { h += setRow(ex, i, st); });
    return h;
  }

  function viewSession() {
    var a = data.active;
    if (!a) { ui.view = 'home'; return viewHome(); }
    var s = P.sessions[a.sessionKey];
    var h = '<div class="session-bar"><div class="row"><div class="grow"><h1>' + esc(s.name) + '</h1>' +
      '<div class="muted small">' + esc(fmtDate(a.date)) + ' · <span id="elapsed">' +
      L.formatDuration((Date.now() - a.startedAt) / 1000) + '</span></div></div>' +
      '<button class="btn-primary" data-act="finish">Seansı bitir</button></div></div>';
    var done = {};
    s.exercises.forEach(function (ex) {
      if (done[ex.key]) return;
      if (ex.superset) {
        var group = s.exercises.filter(function (e) { return e.superset === ex.superset; });
        h += '<div class="card superset"><p class="muted small">Süperset · ' + group.length + ' hareket art arda, sonra dinlen</p>';
        group.forEach(function (g) { done[g.key] = true; h += '<div class="sub">' + exBlock(g, false) + '</div>'; });
        h += '</div>';
      } else {
        done[ex.key] = true;
        var skip = L.shouldSkipExercise(ex, a.sessionKey, data.sessions, a.date);
        h += '<div class="card' + (skip ? ' dim' : '') + '">' + exBlock(ex, skip) + '</div>';
      }
    });
    h += '<button class="btn-danger btn-block" data-act="discard" style="margin-top:16px">Seansı sil (kaydetme)</button>';
    return h;
  }

  function viewStretch() {
    var t = today(), on = data.stretch.days[t] || [], total = P.stretches.length;
    var streak = L.stretchStreak(data.stretch.days, t, total);
    var h = '<h1>Esneme</h1><p class="muted">' + esc(fmtDate(t)) + ' · ' + on.length + '/' + total +
      ' · Seri: <b>' + streak + ' gün</b></p><div class="progress"><i style="width:' +
      Math.round(on.length / total * 100) + '%"></i></div>';
    P.stretches.forEach(function (s, i) {
      var isOn = on.indexOf(i) >= 0;
      h += '<button class="stretch-item' + (isOn ? ' on' : '') + '" data-stretch="' + i + '">' +
        '<span class="tick">' + (isOn ? '✓' : i + 1) + '</span><span><b>' + esc(s.name) + '</b><br>' +
        '<span class="dose">' + esc(s.dose) + ' · ' + esc(s.target) + '</span></span></button>';
    });
    h += '<div class="card small muted">' + P.stretchRules.map(esc).join('<br>') + '</div>';
    return h;
  }

  function viewHistory() {
    var list = data.sessions.slice().sort(function (a, b) { return b.endedAt - a.endedAt; });
    var h = '<h1>Geçmiş</h1>';
    if (!list.length) return h + '<p class="muted">Henüz tamamlanan seans yok.</p>';
    list.forEach(function (s) {
      var keys = Object.keys(s.entries || {});
      var open = ui.openHist === s.id;
      h += '<div class="card"><button class="hist-item btn-block" style="background:none;border:none;padding:0" data-hist="' + esc(s.id) + '">' +
        '<div class="row"><div class="grow"><b>' + esc(s.name) + '</b><br><span class="muted small">' + esc(fmtDate(s.date)) +
        '</span></div><span class="muted small">' + s.durationMin + ' dk · ' + keys.length + ' hareket</span></div></button>';
      if (open) {
        keys.forEach(function (k) {
          var ex = findEx(k) || { key: k, name: k, type: 'weight' };
          h += '<button class="hist-ex btn-block" style="text-align:left;margin-top:6px" data-exhist="' + esc(k) + '">' + esc(ex.name) +
            '<br><span class="muted small">' + esc(s.entries[k].map(function (x) { return L.formatSet(x, ex) + (x.u && ex.type === 'weight' ? ' ' + x.u : ''); }).join(' · ')) + '</span></button>';
        });
      }
      h += '</div>';
    });
    return h;
  }

  function viewExercise() {
    var ex = findEx(ui.exKey) || { key: ui.exKey, name: ui.exKey, type: 'weight' };
    var hist = L.historyFor(data.sessions, ui.exKey);
    var h = '<button class="link" data-back>‹ geri</button><h1>' + esc(ex.name) + '</h1>';
    if (!hist.length) return h + '<p class="muted">Kayıt yok.</p>';
    h += '<table><tr><th>Tarih</th><th>Setler</th></tr>';
    hist.forEach(function (x) {
      h += '<tr><td>' + esc(fmtDate(x.date)) + '</td><td>' + esc(x.sets.map(function (s) {
        return L.formatSet(s, ex) + (s.u && ex.type === 'weight' ? ' ' + s.u : '') + (s.rir != null ? ' @' + numStr(s.rir) : '');
      }).join(' · ')) + '</td></tr>';
    });
    return h + '</table>';
  }

  function viewBackup() {
    return '<h1>Yedek</h1><p class="muted">Tüm veri yalnız bu cihazda (tarayıcı deposu). Düzenli dışa aktar; ' +
      'uygulama silinirse ya da Safari verisi temizlenirse kayıtlar gider.</p>' +
      '<div class="card"><p>' + data.sessions.length + ' seans · ' + Object.keys(data.stretch.days).length + ' esneme günü</p>' +
      '<button class="btn-primary btn-block btn-big" data-act="export">Dışa aktar (JSON)</button>' +
      '<button class="btn-block btn-big" style="margin-top:10px" data-act="import">İçe aktar…</button></div>' +
      '<p class="muted small">Program ' + esc(P.version) + '</p>';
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
    var navKey = ui.view === 'session' ? 'home' : (ui.view === 'exercise' ? 'history' : ui.view);
    Array.prototype.forEach.call($nav.querySelectorAll('[data-nav]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-nav') === navKey);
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
      if (nv === 'home' && data.active) nv = 'session';
      return go(nv);
    }
    if (t.hasAttribute('data-start')) { unlockAudio(); return requestStart(t.getAttribute('data-start')); }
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
      if (arr.length === P.stretches.length && p < 0) toast('Esneme tamam!');
      return;
    }
    var act = t.getAttribute('data-act');
    if (act === 'resume') return go('session');
    if (act === 'finish') {
      var cnt = 0;
      Object.keys(data.active.entries).forEach(function (k) {
        data.active.entries[k].forEach(function (x) { if (x.done) cnt++; });
      });
      return ask('<h2>Seansı bitir?</h2><p>' + cnt + ' işaretli set kaydedilecek. İşaretlenmemiş setler kaydedilmez.</p>', [
        { label: 'Vazgeç' },
        { label: 'Bitir ve kaydet', cls: 'btn-primary', action: finishSession }
      ]);
    }
    if (act === 'discard') {
      return ask('<h2>Seans silinsin mi?</h2><p>Bu seansın girişleri kaydedilmeden silinir.</p>', [
        { label: 'Vazgeç' },
        { label: 'Sil', cls: 'btn-danger', action: function () {
          data.active = null; data.timer = null; save(); renderTimer(); go('home');
        } }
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
        return ask('<h2>İçe aktarılamadı</h2><p>' + esc(err) + '</p>', [{ label: 'Tamam' }]);
      }
      var d = obj.data;
      ask('<h2>Yedek içe aktarılsın mı?</h2><p>Yedekte ' + d.sessions.length + ' seans var (' +
        esc((obj.exportedAt || '').slice(0, 10)) + '). <b>Bu cihazdaki mevcut veri tamamen değiştirilecek</b> ' +
        '(şu an ' + data.sessions.length + ' seans).</p>', [
        { label: 'Vazgeç' },
        { label: 'İçe aktar', cls: 'btn-primary', action: function () {
          var e2 = emptyData();
          Object.keys(e2).forEach(function (k) { if (d[k] === undefined) d[k] = e2[k]; });
          data = d; save(); renderTimer(); go('home'); toast('Yedek yüklendi');
        } }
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
