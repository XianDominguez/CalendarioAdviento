(() => {
  const YEAR = 2026, TOTAL = 24;
  const K = d => `adviento_${YEAR}_dia_${d}`;
  const UI_KEY = `adviento_${YEAR}_preview_ui`, CACHE_KEY = `adviento_${YEAR}_dias_cache`;
  const $ = id => document.getElementById(id);
  const ICON = { carta: '💌', vale: '🎟️', recuerdo: '📸', reto: '🎯', video: '🎬', wordle: '🔤', heardle: '🎧', patos: '🦆', puzzle: '🧩', sopa: '🔠', dardos: '🎯', preguntas: '❓', topos: '🔨' };
  const LABEL = { carta: 'Carta', vale: 'Vale', recuerdo: 'Recuerdo', reto: 'Reto', video: 'Vídeo', wordle: 'Wordle', heardle: 'Heardle', patos: 'Pesca de patos', puzzle: 'Puzzle', sopa: 'Sopa de letras', dardos: 'Dardos', preguntas: 'Preguntas', topos: 'Topos' };
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: k => { try { localStorage.removeItem(k); } catch {} }
  };

  let dias = [], previewOn = false, clockOffset = 0, lastMax = -1, recompensas = [];
  const now = () => new Date(Date.now() + clockOffset);   // hora del servidor si hay conexión
  const params = new URLSearchParams(location.search);
  if (params.get('preview') === '1') { store.set(UI_KEY, '1'); previewOn = true; }

  // Día máximo abierto según la fecha real del dispositivo
  function maxDay() {
    const n = now(), y = n.getFullYear(), m = n.getMonth();
    if (y < YEAR || (y === YEAR && m < 11)) return 0;
    if (y > YEAR || m > 11) return TOTAL;
    return Math.min(n.getDate(), TOTAL);
  }
  const isReady = d => d && d.listo !== false;
  const isOpened = n => store.get(K(n)) === '1';

  async function loadData() {
    try {
      const r = await fetch(`dias.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw 0;
      const sv = Date.parse(r.headers.get('Date'));
      if (!isNaN(sv)) clockOffset = sv + (+r.headers.get('Age') || 0) * 1000 - Date.now();
      const j = await r.json();
      store.set(CACHE_KEY, JSON.stringify(j));
      return j;
    } catch {
      try { return JSON.parse(store.get(CACHE_KEY)) || []; } catch { return []; }
    }
  }

  function render() {
    const max = maxDay(), grid = $('grid');
    grid.innerHTML = '';
    let opened = 0;
    for (let n = 1; n <= TOTAL; n++) {
      const d = dias.find(x => x.dia === n);
      const unlocked = previewOn || n <= max;
      const open = isOpened(n);
      if (open) opened++;
      const b = document.createElement('button');
      b.className = 'door ' + (open ? 'opened' : unlocked && isReady(d) ? 'available' : 'locked');
      b.dataset.n = n;
      const num = document.createElement('span'); num.className = 'n'; num.textContent = n;
      const ic = document.createElement('small');
      ic.textContent = open ? (ICON[d && d.tipo] || '✨') : !unlocked ? '🔒' : isReady(d) ? '' : '⏳';
      b.append(num, ic);
      b.onclick = () => onDoor(n, b);
      grid.appendChild(b);
    }
    const c = $('contador');
    c.hidden = max === 0 && !previewOn;
    c.textContent = `${opened} de ${TOTAL} puertas abiertas`;
    $('cuentaatras').hidden = max !== 0 || previewOn;
    $('siguiente').hidden = previewOn || max === 0 || max >= TOTAL;
    lastMax = max;
    updatePuntos();
  }

  function onDoor(n, el) {
    const d = dias.find(x => x.dia === n);
    const real = n <= maxDay();
    if (!previewOn && !real) {
      shake(el);
      return toast(maxDay() === 0 ? 'Todavía no es diciembre 🎄' : `Esta puerta se abre el ${n} de diciembre`);
    }
    if (!isReady(d)) { shake(el); return toast('Esta sorpresa se está preparando… ⏳'); }
    const first = !isOpened(n);
    if (real && first) store.set(K(n), '1');   // la vista previa no guarda progreso
    showModal(d, real);
    if (real && first) { render(); const nb = document.querySelector(`[data-n="${n}"]`); nb && nb.classList.add('pop'); }
  }

  function buildVideo(d) {
    const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(d.video);
    if (m) {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${m[1]}?playsinline=1&rel=0`;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.title = d.titulo || 'Vídeo';
      return f;
    }
    const v = document.createElement('video');
    v.controls = true; v.setAttribute('playsinline', ''); v.preload = 'metadata';
    if (d.imagen) v.poster = d.imagen;
    v.src = d.video;
    v.onerror = () => { const p = document.createElement('p'); p.textContent = 'No se ha podido cargar el vídeo.'; v.replaceWith(p); };
    return v;
  }

  // ---------- Wordle propio ----------
  let wKey = null;
  const norm = s => s.toUpperCase().replace(/Ñ/g, '#').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/#/g, 'Ñ');
  function stopWordle() { if (wKey) { document.removeEventListener('keydown', wKey); wKey = null; } }
  function startWordle(d, persist, onDone) {
    const target = norm(d.palabra).replace(/[^A-ZÑ]/g, ''), N = target.length, MAX = d.intentos || 6;
    const SK = `adviento_${YEAR}_wordle_${d.dia}`;
    let guesses = [], cur = '';
    if (persist) { try { guesses = JSON.parse(store.get(SK)) || []; } catch {} }
    const root = $('m-wordle'); root.innerHTML = '';
    const board = document.createElement('div'); board.className = 'wb';
    const rows = [], tiles = [];
    for (let r = 0; r < MAX; r++) {
      const row = document.createElement('div'); row.className = 'wr'; row.style.setProperty('--n', N);
      const t = [];
      for (let c = 0; c < N; c++) { const x = document.createElement('div'); x.className = 'wt'; row.appendChild(x); t.push(x); }
      board.appendChild(row); rows.push(row); tiles.push(t);
    }
    const kb = document.createElement('div'); kb.className = 'wk'; const keyEls = {};
    [['Q','W','E','R','T','Y','U','I','O','P'], ['A','S','D','F','G','H','J','K','L','Ñ'], ['ENTER','Z','X','C','V','B','N','M','⌫']].forEach(line => {
      const r = document.createElement('div');
      line.forEach(k => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = k === 'ENTER' ? 'Enviar' : k;
        if (k.length > 1 || k === '⌫') b.className = 'w';
        b.onclick = () => press(k); r.appendChild(b); keyEls[k] = b;
      });
      kb.appendChild(r);
    });
    root.append(board, kb);

    const won = () => guesses.length && guesses[guesses.length - 1] === target;
    const over = () => won() || guesses.length >= MAX;
    function score(g) {
      const res = Array(N).fill('x'), pool = {};
      for (let i = 0; i < N; i++) { if (g[i] === target[i]) res[i] = 'c'; else pool[target[i]] = (pool[target[i]] || 0) + 1; }
      for (let i = 0; i < N; i++) if (res[i] !== 'c' && pool[g[i]] > 0) { res[i] = 'p'; pool[g[i]]--; }
      return res;
    }
    function paint(animRow) {
      const best = {};
      for (let r = 0; r < MAX; r++) {
        const g = guesses[r], sc = g ? score(g) : null;
        for (let c = 0; c < N; c++) {
          const t = tiles[r][c]; t.style.animationDelay = '';
          if (g) {
            t.textContent = g[c]; t.className = 'wt ' + sc[c] + (r === animRow ? ' flip' : '');
            if (r === animRow) t.style.animationDelay = c * 0.18 + 's';
            const rank = { x: 1, p: 2, c: 3 };
            if (!best[g[c]] || rank[sc[c]] > rank[best[g[c]]]) best[g[c]] = sc[c];
          } else if (r === guesses.length && !over()) {
            t.textContent = cur[c] || ''; t.className = 'wt' + (cur[c] ? ' f' : '');
          } else { t.textContent = ''; t.className = 'wt'; }
        }
      }
      Object.keys(keyEls).forEach(k => { if (k.length === 1 && k !== '⌫') keyEls[k].className = best[k] || ''; });
      kb.hidden = over() && animRow === undefined;
    }
    function press(k) {
      if (over()) return;
      if (k === 'ENTER') {
        if (cur.length < N) { const row = rows[guesses.length]; shake(row); return toast(`Faltan letras: son ${N}`); }
        guesses.push(cur); cur = '';
        if (persist) store.set(SK, JSON.stringify(guesses));
        paint(guesses.length - 1);
        if (over()) setTimeout(() => { kb.hidden = true; onDone(!!won()); }, N * 180 + 600);
      } else if (k === '⌫') { cur = cur.slice(0, -1); paint(); }
      else if (cur.length < N) { cur += k; paint(); }
    }
    wKey = e => {
      if ($('modal').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') press('ENTER');
      else if (e.key === 'Backspace') press('⌫');
      else { const k = norm(e.key); if (/^[A-ZÑ]$/.test(k)) press(k); }
    };
    document.addEventListener('keydown', wKey);
    paint();
    if (over()) onDone(!!won());
  }

  // ---------- Puntos y recompensas ----------
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  // En modo vista previa los puntos se guardan aparte (prefijo pv_) para no mezclarlos con los reales
  const pfx = () => `adviento_${YEAR}_${previewOn ? 'pv_' : ''}`;
  const PK = n => `${pfx()}pts_${n}`;
  const canjesKey = () => `${pfx()}canjes`, REC_CACHE = `adviento_${YEAR}_recompensas_cache`;
  const getCanjes = () => { try { return JSON.parse(store.get(canjesKey())) || []; } catch { return []; } };
  const earned = () => { let s = 0; for (let n = 1; n <= TOTAL; n++) s += +store.get(PK(n)) || 0; return s; };
  const balance = () => earned() - getCanjes().reduce((s, c) => s + (+c.coste || 0), 0);
  function updatePuntos() {
    const b = $('puntos');
    b.hidden = !(earned() > 0 || getCanjes().length > 0 || previewOn);
    b.textContent = `⭐ ${balance()} puntos · Canjear`;
  }
  async function loadRecompensas() {
    try {
      const r = await fetch(`recompensas.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw 0;
      const j = await r.json(); store.set(REC_CACHE, JSON.stringify(j)); return j;
    } catch { try { return JSON.parse(store.get(REC_CACHE)) || []; } catch { return []; } }
  }
  function renderTienda() {
    const g = $('m-game'); g.innerHTML = '';
    const canjes = getCanjes(), bal = balance();
    $('m-titulo').textContent = `⭐ ${bal} puntos`;
    const avail = recompensas.filter(r => r.repetible || !canjes.some(c => c.id === (r.id || r.titulo)));
    g.appendChild(mk('h3', 'rh', 'Premios'));
    if (!avail.length) g.appendChild(mk('p', 'hinfo', recompensas.length ? '¡Lo has canjeado todo! 🎉' : 'Pronto habrá premios por aquí… 🎁'));
    avail.forEach(r => {
      const box = mk('div', 'rw'), x = mk('div', 'x');
      x.append(mk('b', null, r.titulo), mk('small', null, `${r.coste} puntos`));
      const btn = mk('button', null, 'Canjear'); btn.type = 'button'; btn.disabled = bal < r.coste;
      let armed = 0;
      btn.onclick = () => {
        if (!armed) { btn.textContent = '¿Seguro?'; armed = setTimeout(() => { armed = 0; btn.textContent = 'Canjear'; }, 3000); return; }
        clearTimeout(armed);
        if (balance() < r.coste) return;
        const l = getCanjes(); l.push({ id: r.id || r.titulo, titulo: r.titulo, coste: r.coste, icono: r.icono, ts: Date.now() });
        store.set(canjesKey(), JSON.stringify(l));
        updatePuntos(); renderTienda(); toast('¡Canjeado! 🎁 Enséñaselo a tu amor 😘');
      };
      box.append(mk('span', 'i', r.icono || '🎁'), x, btn); g.appendChild(box);
    });
    if (canjes.length) {
      g.appendChild(mk('h3', 'rh', 'Canjeados'));
      canjes.slice().reverse().forEach(c => {
        const box = mk('div', 'rw used'), x = mk('div', 'x');
        x.append(mk('b', null, c.titulo), mk('small', null, 'Canjeado el ' + new Date(c.ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })));
        box.append(mk('span', 'i', c.icono || '🎁'), x, mk('span', 'i', '✅')); g.appendChild(box);
      });
    }
  }
  function showTienda() {
    stopWordle(); stopHeardle(); stopGame();
    $('m-tipo').textContent = '🎁 Recompensas';
    $('m-msg').textContent = 'Gana puntos en los minijuegos y cámbialos por premios.';
    const img = $('m-img'); img.onerror = null; img.removeAttribute('src'); img.hidden = true;
    const vid = $('m-video'); vid.innerHTML = ''; vid.hidden = true;
    ['m-wordle', 'm-heardle'].forEach(i => { $(i).innerHTML = ''; $(i).hidden = true; });
    $('m-final').hidden = true; $('m-link').hidden = true;
    $('m-game').hidden = false;
    renderTienda();
    $('modal').hidden = false;
    $('modal').querySelector('.sheet').scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }

  // ---------- Minijuegos ----------
  let gStop = null;
  function stopGame() { if (gStop) { gStop(); gStop = null; } $('m-game').innerHTML = ''; }

  // Envoltorio de juegos con puntos: una sola partida puntúa; después, práctica sin puntos
  function pointsGame(d, persist, build, finish, label) {
    const root = $('m-game'); root.innerHTML = '';
    const prev = store.get(PK(d.dia));
    const summary = (score, mode) => {
      root.innerHTML = '';
      const box = mk('div', 'gres');
      box.append(mk('b', null, `⭐ ${score} ${score === 1 ? 'punto' : 'puntos'}`),
        mk('span', null, mode === 'new' ? (previewOn ? 'Sumados al monedero (modo prueba) 🎁' : 'Sumados a tu monedero 🎁') : mode === 'prev' ? 'Ya conseguidos: cada juego puntúa una sola vez' : 'Partida de práctica (sin puntos)'));
      const again = mk('button', 'gbtn alt', 'Jugar otra vez (sin puntos)'); again.type = 'button';
      again.onclick = () => run(false);
      root.append(box, again);
      finish('');
    };
    const run = scoring => {
      finish(null); root.innerHTML = '';
      const cl = build(root, score => {
        cl && cl(); gStop = null;
        if (scoring) { store.set(PK(d.dia), String(score)); updatePuntos(); }
        summary(score, scoring ? 'new' : 'practice');
      });
      gStop = cl;
    };
    if (prev !== null) summary(+prev || 0, 'prev');
    else { const b = mk('button', 'gbtn', label); b.type = 'button'; b.onclick = () => run(true); root.appendChild(b); }
  }

  // --- Pesca de patitos de goma con caña ---
  function buildPatos(d) {
    return (root, end) => {
      const DUR = +d.duracion || 30, PTS = +d.puntosPato || 10, DIF = +d.dificultad || 1;
      const W = 320, H = 300, WY = 96, TIPY = 22, HR = 5;
      const hud = mk('div', 'ghud'), sc = mk('span', null, '⭐ 0'), tm = mk('span', null, `⏱ ${DUR} s`);
      hud.append(sc, tm);
      const cv = mk('canvas', 'pcv'), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      root.append(hud, cv, mk('p', 'hinfo', 'Toca el agua para lanzar el anzuelo. Se mueven: apunta un poco por delante. Las botas restan.'));

      let score = 0, ducks = [], pops = [], ripples = [], raf = 0, over = false, spawnAt = .2;
      const hook = { x: W / 2, y: TIPY + 6, st: 'idle', t: 0, got: null, tx: W / 2 };
      let tipX = W / 2;
      const t0 = performance.now(); let last = t0;

      function spawn() {
        const r = Math.random(), dir = Math.random() < .5 ? 1 : -1;
        let kind = 'duck', s = 1, pts = PTS, v = (80 + Math.random() * 90) * DIF;
        if (r < .12) { kind = 'gold'; s = .75; pts = PTS * 5; v = (210 + Math.random() * 60) * DIF; }
        else if (r < .38) { s = .68; pts = PTS * 2; v = (120 + Math.random() * 90) * DIF; }
        else if (r < .52) { kind = 'boot'; pts = -PTS; v = (70 + Math.random() * 50) * DIF; }
        ducks.push({ x: dir > 0 ? -30 : W + 30, dir, v, s, kind, pts, ph: Math.random() * 6.28, caught: false });
      }
      function cast(x) {
        if (hook.st !== 'idle') return;
        hook.tx = Math.max(10, Math.min(W - 10, x)); hook.st = 'move'; hook.t = 0; hook.got = null;
      }
      function update(dt) {
        if (hook.st === 'idle' || hook.st === 'move') {
          const dx = hook.tx - tipX, step = 1100 * dt;
          tipX = Math.abs(dx) <= step ? hook.tx : tipX + Math.sign(dx) * step;
          hook.x = tipX; hook.y = TIPY + 6;
          if (hook.st === 'move' && tipX === hook.tx) { hook.st = 'drop'; hook.t = 0; }
        } else if (hook.st === 'drop') {
          hook.t += dt;
          hook.y = TIPY + 6 + (WY - TIPY - 6) * Math.min(1, hook.t / .3);
          if (hook.t >= .3) {
            hook.y = WY; ripples.push({ x: hook.x, t: 0 });
            let best = null, bd = 1e9;
            ducks.forEach(k => { if (k.caught) return; const dx = Math.abs(k.x - hook.x); if (dx <= 18 * k.s + HR && dx < bd) { bd = dx; best = k; } });
            if (best) { best.caught = true; hook.got = best; }
            hook.st = 'reel'; hook.t = 0;
          }
        } else {
          hook.t += dt;
          const p = Math.min(1, hook.t / (hook.got ? .55 : .35));
          hook.y = WY - (WY - TIPY - 6) * p;
          if (hook.got) hook.got.x = hook.x;
          if (p >= 1) {
            if (hook.got) {
              score = Math.max(0, score + hook.got.pts); sc.textContent = `⭐ ${score}`;
              pops.push({ x: hook.x, y: TIPY + 34, txt: (hook.got.pts > 0 ? '+' : '') + hook.got.pts, bad: hook.got.pts < 0, t: 0 });
              ducks = ducks.filter(k => k !== hook.got);
            }
            hook.got = null; hook.st = 'idle';
          }
        }
        ducks = ducks.filter(k => { if (!k.caught) { k.x += k.dir * k.v * dt; } return k.caught || (k.x > -50 && k.x < W + 50); });
        ripples.forEach(r => r.t += dt); ripples = ripples.filter(r => r.t < .5);
        pops.forEach(p => p.t += dt); pops = pops.filter(p => p.t < .9);
      }
      function drawDuck(x, y, s, dir, gold) {
        ctx.save(); ctx.translate(x, y); ctx.scale(dir * s, s);
        if (gold) { ctx.shadowColor = '#fff6a8'; ctx.shadowBlur = 14; }
        const body = gold ? '#ffc400' : '#ffdc1f';
        ctx.fillStyle = body; ctx.strokeStyle = 'rgba(140,90,0,.55)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.ellipse(-16, -4, 7, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 2, 18, 12, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(13, -12, 9, 0, 7); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff8a1f'; ctx.beginPath(); ctx.ellipse(22, -10, 6.5, 3.6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = gold ? '#e5a800' : '#f2c200'; ctx.beginPath(); ctx.ellipse(-3, 3, 9, 6, -.2, 0, 7); ctx.fill();
        ctx.fillStyle = '#2b1a14'; ctx.beginPath(); ctx.arc(16, -14.5, 1.9, 0, 7); ctx.fill();
        ctx.restore();
      }
      function draw(now) {
        const tt = now / 1000;
        let g = ctx.createLinearGradient(0, 0, 0, WY); g.addColorStop(0, '#bfe3f7'); g.addColorStop(1, '#eaf6fc');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, WY);
        g = ctx.createLinearGradient(0, WY, 0, H); g.addColorStop(0, '#4fa8d8'); g.addColorStop(1, '#1d6a99');
        ctx.fillStyle = g; ctx.fillRect(0, WY, W, H - WY);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath();
        for (let x = 0; x <= W; x += 6) { const y = WY + Math.sin(x / 14 + tt * 2) * 2; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5;
        for (let r = 0; r < 4; r++) { ctx.beginPath(); for (let x = 0; x <= W; x += 8) { const y = WY + 40 + r * 38 + Math.sin(x / 20 + tt + r) * 3; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        ripples.forEach(r => {
          ctx.strokeStyle = `rgba(255,255,255,${.8 * (1 - r.t / .5)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(r.x, WY + 2, 4 + r.t * 60, 2 + r.t * 18, 0, 0, 7); ctx.stroke();
        });
        ducks.forEach(k => {
          if (k.caught) return;
          const y = WY + 2 + Math.sin(tt * 3 + k.ph) * 2.2;
          if (k.kind === 'boot') {
            ctx.font = '30px -apple-system,system-ui,sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('🥾', k.x, y + 9);
          } else {
            ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(k.x, y + 13 * k.s, 18 * k.s, 3.5 * k.s, 0, 0, 7); ctx.fill();
            drawDuck(k.x, y, k.s, k.dir, k.kind === 'gold');
            if (k.kind === 'gold') { ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✨', k.x + Math.sin(tt * 8) * 6, y - 22); }
          }
        });
        // caña, sedal y anzuelo
        ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(W + 8, 74); ctx.quadraticCurveTo((W + tipX) / 2 + 24, 22, tipX, TIPY); ctx.stroke();
        ctx.strokeStyle = 'rgba(40,30,30,.75)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(tipX, TIPY); ctx.lineTo(hook.x, hook.y); ctx.stroke();
        ctx.strokeStyle = '#555'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(hook.x, hook.y + 4, 4.5, -.3, Math.PI); ctx.stroke();
        if (hook.got) {
          const k = hook.got;
          if (k.kind === 'boot') { ctx.font = '30px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🥾', hook.x, hook.y + 28); }
          else drawDuck(hook.x, hook.y + 20, k.s, k.dir, k.kind === 'gold');
        }
        pops.forEach(p => {
          ctx.globalAlpha = 1 - p.t / .9; ctx.font = '700 26px -apple-system,system-ui,sans-serif'; ctx.textAlign = 'center';
          ctx.lineWidth = 5; ctx.strokeStyle = '#3a1d25'; ctx.strokeText(p.txt, p.x, p.y - p.t * 40);
          ctx.fillStyle = p.bad ? '#ff9aa6' : '#fff'; ctx.fillText(p.txt, p.x, p.y - p.t * 40);
          ctx.globalAlpha = 1;
        });
      }
      function loop(now) {
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        const el = (now - t0) / 1000;
        if (el >= DUR) { over = true; return end(score); }
        tm.textContent = `⏱ ${Math.ceil(DUR - el)} s`;
        spawnAt -= dt;
        if (spawnAt <= 0 && ducks.length < 8) { spawn(); spawnAt = (.35 + Math.random() * .4) / DIF; }
        update(dt); draw(now);
        raf = requestAnimationFrame(loop);
      }
      cv.onpointerdown = e => { e.preventDefault(); const r = cv.getBoundingClientRect(); cast((e.clientX - r.left) / r.width * W); };
      raf = requestAnimationFrame(loop);
      return () => { over = true; cancelAnimationFrame(raf); };
    };
  }

  // --- Dale al topo ---
  function buildTopos(d) {
    return (root, end) => {
      const DUR = +d.duracion || 45, PTS = +d.puntosTopo || 5;
      const W = 320, H = 300, XS = [56, 160, 264], YS = [108, 190, 272], RISE = .14, FALL = .14;
      const hud = mk('div', 'ghud'), sc = mk('span', null, '⭐ 0'), tm = mk('span', null, `⏱ ${DUR} s`);
      hud.append(sc, tm);
      const cv = mk('canvas', 'pcv'), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      root.append(hud, cv, mk('p', 'hinfo', `Toca cada topo antes de que se esconda: +${PTS} puntos por topo.`));
      let score = 0, moles = [], pops = [], raf = 0, spawnAt = .4;
      const t0 = performance.now(); let last = t0;
      const upOf = m => {
        if (m.hit) return m.up0 * Math.max(0, 1 - m.ht / .3);
        return m.t < RISE ? m.t / RISE : m.t < RISE + m.life ? 1 : Math.max(0, 1 - (m.t - RISE - m.life) / FALL);
      };
      function spawn(el) {
        const free = [];
        for (let i = 0; i < 9; i++) if (!moles.some(m => m.h === i)) free.push(i);
        if (!free.length) return;
        moles.push({ h: free[Math.floor(Math.random() * free.length)], t: 0, life: Math.max(.5, 1.1 - el * .013), hit: false, up0: 0, ht: 0 });
      }
      function update(dt, el) {
        spawnAt -= dt;
        if (spawnAt <= 0 && moles.length < 3) { spawn(el); spawnAt = Math.max(.3, .8 - el * .011) * (.75 + Math.random() * .5); }
        moles.forEach(m => { if (m.hit) m.ht += dt; else m.t += dt; });
        moles = moles.filter(m => m.hit ? m.ht < .3 : m.t < RISE + m.life + FALL);
        pops.forEach(p => { p.t += dt; });
        pops = pops.filter(p => p.t < .7);
      }
      function drawMole(m, cx, cy) {
        const up = upOf(m); if (up <= 0) return;
        const my = cy + 34 - up * 52;
        ctx.save();
        ctx.beginPath(); ctx.rect(cx - 60, cy - 100, 120, 102); ctx.clip();
        ctx.fillStyle = '#8a5a3c';
        ctx.beginPath(); ctx.arc(cx - 22, my - 24, 8, 0, 7); ctx.arc(cx + 22, my - 24, 8, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx, my, 28, 34, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#e8b9a0'; ctx.beginPath(); ctx.ellipse(cx, my + 8, 17, 15, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#e98a9a'; ctx.beginPath(); ctx.ellipse(cx, my + 1, 7, 5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(cx - 5, my + 7, 4.5, 6); ctx.fillRect(cx + .5, my + 7, 4.5, 6);
        ctx.strokeStyle = '#2b1420'; ctx.fillStyle = '#2b1420'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        [-10, 10].forEach(dx => {
          if (m.hit) { ctx.beginPath(); ctx.moveTo(cx + dx - 4, my - 13); ctx.lineTo(cx + dx + 4, my - 5); ctx.moveTo(cx + dx + 4, my - 13); ctx.lineTo(cx + dx - 4, my - 5); ctx.stroke(); }
          else { ctx.beginPath(); ctx.arc(cx + dx, my - 9, 3.6, 0, 7); ctx.fill(); }
        });
        ctx.restore();
      }
      function draw() {
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9bd873'); g.addColorStop(1, '#5fa84a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) {
          const cx = XS[i % 3], cy = YS[Math.floor(i / 3)];
          ctx.fillStyle = '#3b2416'; ctx.beginPath(); ctx.ellipse(cx, cy, 40, 14, 0, 0, 7); ctx.fill();
          const m = moles.find(x => x.h === i); if (m) drawMole(m, cx, cy);
          ctx.fillStyle = '#6fb852'; ctx.strokeStyle = '#3f7a31'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(cx, cy, 42, 15, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
        }
        pops.forEach(p => {
          ctx.globalAlpha = 1 - p.t / .7;
          ctx.font = '700 26px -apple-system,system-ui,sans-serif'; ctx.textAlign = 'center';
          ctx.lineWidth = 5; ctx.strokeStyle = '#3a1d25'; ctx.strokeText(`+${PTS}`, p.x, p.y - p.t * 40);
          ctx.fillStyle = '#fff'; ctx.fillText(`+${PTS}`, p.x, p.y - p.t * 40);
          ctx.globalAlpha = 1;
        });
      }
      function loop(now) {
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        const el = (now - t0) / 1000;
        if (el >= DUR) { cancelAnimationFrame(raf); return end(score); }
        tm.textContent = `⏱ ${Math.ceil(DUR - el)} s`;
        update(dt, el); draw();
        raf = requestAnimationFrame(loop);
      }
      cv.onpointerdown = e => {
        e.preventDefault();
        const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
        for (const m of moles) {
          if (m.hit || upOf(m) < .25) continue;
          const cx = XS[m.h % 3], cy = YS[Math.floor(m.h / 3)];
          if (Math.abs(x - cx) < 44 && y > cy - 80 && y < cy + 14) {
            m.up0 = upOf(m); m.hit = true; m.ht = 0;
            score += PTS; sc.textContent = `⭐ ${score}`;
            pops.push({ x: cx, y: cy - 56, t: 0 });
            break;
          }
        }
      };
      raf = requestAnimationFrame(loop);
      return () => { cancelAnimationFrame(raf); };
    };
  }

  // --- Dardos ---
  function buildDardos(d) {
    return (root, end) => {
      const N = +d.dardos || 5, S = 300, C = 150, R = 138;
      const RINGS = [[1, 5, '#25694d'], [.75, 10, '#f3e2c7'], [.5, 20, '#b0303f'], [.25, 30, '#f3e2c7'], [.09, 50, '#f2c46d']];
      const hud = mk('div', 'ghud'), left = mk('span', null, `🎯 ${N} dardos`), sc = mk('span', null, '⭐ 0');
      hud.append(left, sc);
      const cv = mk('canvas', 'dcv'), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = cv.height = S * dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      const btn = mk('button', 'gbtn', '🎯 ¡Lanzar!'); btn.type = 'button';
      root.append(hud, cv, btn);
      let score = 0, thrown = [], pop = null, busy = false, done = false, raf = 0, timer = 0, t = 0, last = performance.now();
      const cross = { x: C, y: C };
      const ch = (x, y) => { ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.moveTo(x - 20, y); ctx.lineTo(x + 20, y); ctx.moveTo(x, y - 20); ctx.lineTo(x, y + 20); };
      function draw() {
        ctx.clearRect(0, 0, S, S);
        ctx.fillStyle = '#3a1d25'; ctx.beginPath(); ctx.arc(C, C, R + 8, 0, 7); ctx.fill();
        RINGS.forEach(([f, , col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(C, C, R * f, 0, 7); ctx.fill(); });
        thrown.forEach(p => {
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fill();
          ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, 7); ctx.fill();
        });
        if (!busy && !done) {
          ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ch(cross.x, cross.y); ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = '#3a1d25'; ch(cross.x, cross.y); ctx.stroke();
        }
        if (pop) {
          ctx.font = '700 24px -apple-system,system-ui,sans-serif'; ctx.textAlign = 'center';
          ctx.lineWidth = 5; ctx.strokeStyle = '#3a1d25'; ctx.strokeText(pop.txt, pop.x, pop.y);
          ctx.fillStyle = '#fff'; ctx.fillText(pop.txt, pop.x, pop.y);
        }
      }
      function loop(now) {
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        if (!busy) t += dt * (1 + thrown.length * .22);
        cross.x = C + R * .95 * Math.sin(t * 1.7); cross.y = C + R * .95 * Math.sin(t * 2.3 + 1);
        draw(); raf = requestAnimationFrame(loop);
      }
      function throwDart() {
        if (busy || done) return;
        busy = true; btn.disabled = true;
        const an = Math.random() * 6.283, rr = Math.random() * 7;
        const x = cross.x + Math.cos(an) * rr, y = cross.y + Math.sin(an) * rr, dist = Math.hypot(x - C, y - C);
        let pts = 0; RINGS.forEach(([f, p]) => { if (dist <= R * f) pts = p; });
        thrown.push({ x, y }); score += pts; sc.textContent = `⭐ ${score}`;
        left.textContent = `🎯 ${N - thrown.length} dardos`;
        pop = { x, y: y - 14, txt: pts ? `+${pts}` : 'Fallo' };
        timer = setTimeout(() => {
          pop = null;
          if (thrown.length >= N) { done = true; cancelAnimationFrame(raf); end(score); }
          else { busy = false; btn.disabled = false; }
        }, 800);
      }
      btn.onclick = throwDart;
      cv.onpointerdown = e => { e.preventDefault(); throwDart(); };
      raf = requestAnimationFrame(loop);
      return () => { done = true; cancelAnimationFrame(raf); clearTimeout(timer); };
    };
  }

  // --- Puzzle de una foto ---
  function startPuzzle(d, persist, finish) {
    const root = $('m-game'); root.innerHTML = '';
    const R = +d.filas || 3, C = +d.columnas || 3, SK = `adviento_${YEAR}_puzzle_${d.dia}`;
    const img = new Image();
    img.onerror = () => { root.innerHTML = ''; root.appendChild(mk('p', 'hinfo', 'No se ha podido cargar la foto.')); };
    img.onload = () => {
      const ar = img.naturalWidth / img.naturalHeight, n = R * C;
      let order = null, moves = 0, sel = -1;
      if (persist) { try { const s = JSON.parse(store.get(SK)); if (s && s.o && s.o.length === n) { order = s.o; moves = s.m || 0; } } catch {} }
      if (!order) {
        order = [...Array(n).keys()];
        do { for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } } while (order.every((p, i) => p === i));
      }
      const solved = () => order.every((p, i) => p === i);
      root.innerHTML = '';
      const info = mk('p', 'hinfo');
      const board = mk('div', 'pz');
      board.style.aspectRatio = ar; board.style.width = `min(100%, ${(50 * ar).toFixed(1)}vh)`;
      board.style.gridTemplateColumns = `repeat(${C},1fr)`; board.style.gridTemplateRows = `repeat(${R},1fr)`;
      const cells = [];
      for (let i = 0; i < n; i++) { const c = mk('div', 'pc'); c.onclick = () => tap(i); board.appendChild(c); cells.push(c); }
      const peek = mk('div', 'peek'); peek.style.backgroundImage = `url("${d.imagen}")`; board.appendChild(peek);
      const pk = mk('button', 'gbtn alt', '👀 Ver la foto'); pk.type = 'button';
      pk.onclick = () => { peek.classList.add('on'); setTimeout(() => peek.classList.remove('on'), 1500); };
      function paint() {
        cells.forEach((c, i) => {
          const p = order[i], r = Math.floor(p / C), cc = p % C;
          c.style.backgroundImage = `url("${d.imagen}")`;
          c.style.backgroundSize = `${C * 100}% ${R * 100}%`;
          c.style.backgroundPosition = `${C > 1 ? cc / (C - 1) * 100 : 0}% ${R > 1 ? r / (R - 1) * 100 : 0}%`;
          c.classList.toggle('sel', i === sel);
        });
        const s = solved();
        board.classList.toggle('done', s); pk.hidden = s;
        info.textContent = s ? `¡Completado en ${moves} movimientos!` : `Toca dos piezas para intercambiarlas · ${moves} movimientos`;
      }
      function tap(i) {
        if (solved()) return;
        if (sel < 0) sel = i;
        else if (sel === i) sel = -1;
        else {
          [order[sel], order[i]] = [order[i], order[sel]]; sel = -1; moves++;
          if (persist) store.set(SK, JSON.stringify({ o: order, m: moves }));
        }
        paint();
        if (solved()) finish(`¡Puzzle completado en ${moves} movimientos! 🧩`);
      }
      root.append(info, board, pk);
      paint();
      if (solved()) finish(`¡Puzzle completado en ${moves} movimientos! 🧩`);
    };
    img.src = d.imagen;
  }

  // --- Sopa de letras ---
  function startSopa(d, persist, finish) {
    const root = $('m-game'); root.innerHTML = '';
    const words = d.palabras.map(raw => ({ raw: String(raw).toUpperCase(), w: norm(String(raw)).replace(/[^A-ZÑ]/g, '') })).filter(x => x.w.length > 1);
    const SZ = Math.max(+d.tamano || 10, ...words.map(x => x.w.length));
    const SK = `adviento_${YEAR}_sopa_${d.dia}`;
    const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const dirs = [[0, 1], [1, 0]];
    if (d.diagonales !== false) dirs.push([1, 1], [-1, 1]);
    if (d.inversas) dirs.push(...dirs.map(([a, b]) => [-a, -b]));
    let grid = null; const placed = {};
    for (let at = 0; at < 80 && !grid; at++) {
      const r = rng(1000 * (+d.dia || 1) + at + 7), g = Array.from({ length: SZ }, () => Array(SZ).fill(''));
      let ok = true;
      for (const x of [...words].sort((p, q) => q.w.length - p.w.length)) {
        let done = false;
        for (let k = 0; k < 300 && !done; k++) {
          const [dr, dc] = dirs[Math.floor(r() * dirs.length)], L = x.w.length;
          const r0 = Math.floor(r() * SZ), c0 = Math.floor(r() * SZ), r1 = r0 + dr * (L - 1), c1 = c0 + dc * (L - 1);
          if (r1 < 0 || r1 >= SZ || c1 < 0 || c1 >= SZ) continue;
          let fit = true;
          for (let i = 0; i < L; i++) { const ch = g[r0 + dr * i][c0 + dc * i]; if (ch && ch !== x.w[i]) { fit = false; break; } }
          if (!fit) continue;
          const cl = [];
          for (let i = 0; i < L; i++) { g[r0 + dr * i][c0 + dc * i] = x.w[i]; cl.push([r0 + dr * i, c0 + dc * i]); }
          placed[x.w] = cl; done = true;
        }
        if (!done) { ok = false; break; }
      }
      if (ok) {
        const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (let i = 0; i < SZ; i++) for (let j = 0; j < SZ; j++) if (!g[i][j]) g[i][j] = A[Math.floor(r() * 26)];
        grid = g;
      }
    }
    if (!grid) { root.appendChild(mk('p', 'hinfo', 'No se ha podido generar la sopa de letras.')); return; }

    let found = [];
    if (persist) { try { found = JSON.parse(store.get(SK)) || []; } catch {} }
    const info = mk('p', 'hinfo'), list = mk('div', 'sw'), gridEl = mk('div', 'sg');
    gridEl.style.setProperty('--n', SZ);
    const chips = words.map(x => { const s = mk('span', null, x.raw); list.appendChild(s); return s; });
    const cells = grid.map((row, r) => row.map((ch, c) => { const e = mk('div', null, ch); e.dataset.r = r; e.dataset.c = c; gridEl.appendChild(e); return e; }));
    root.append(info, list, gridEl);

    const mark = (w, cl) => {
      const i = words.findIndex(x => x.w === w); if (i < 0) return;
      chips[i].classList.add('ok');
      cl.forEach(([r, c]) => { cells[r][c].classList.remove('sel'); cells[r][c].classList.add('f' + (i % 6)); });
    };
    const update = () => {
      info.textContent = `${found.length} de ${words.length} palabras · arrastra el dedo sobre las letras`;
      if (found.length >= words.length) { info.textContent = `¡Las ${words.length} palabras encontradas!`; finish(`¡Has encontrado las ${words.length} palabras! 🔠`); }
    };
    found.forEach(w => placed[w] && mark(w, placed[w]));
    update();

    let start = null, cur = [];
    const cellAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.dataset && e.dataset.r != null ? e : null; };
    const clearSel = () => { cur.forEach(([r, c]) => cells[r][c].classList.remove('sel')); cur = []; };
    function line(a, b) {
      let dr = b[0] - a[0], dc = b[1] - a[1]; const ar = Math.abs(dr), ac = Math.abs(dc);
      if (ar && ac && ar !== ac) {
        if (Math.min(ar, ac) * 2 < Math.max(ar, ac)) { if (ar > ac) dc = 0; else dr = 0; }
        else { const L = Math.round((ar + ac) / 2); dr = Math.sign(dr) * L; dc = Math.sign(dc) * L; }
      }
      const L = Math.max(Math.abs(dr), Math.abs(dc)), sr = Math.sign(dr), sc = Math.sign(dc), out = [];
      for (let i = 0; i <= L; i++) { const r = a[0] + sr * i, c = a[1] + sc * i; if (r < 0 || r >= SZ || c < 0 || c >= SZ) break; out.push([r, c]); }
      return out;
    }
    gridEl.addEventListener('pointerdown', e => {
      const c = cellAt(e.clientX, e.clientY); if (!c) return;
      e.preventDefault(); try { gridEl.setPointerCapture(e.pointerId); } catch {}
      start = [+c.dataset.r, +c.dataset.c]; clearSel(); cur = [start]; cells[start[0]][start[1]].classList.add('sel');
    });
    gridEl.addEventListener('pointermove', e => {
      if (!start) return;
      const c = cellAt(e.clientX, e.clientY); if (!c) return;
      const nl = line(start, [+c.dataset.r, +c.dataset.c]);
      clearSel(); cur = nl; cur.forEach(([r, cc]) => cells[r][cc].classList.add('sel'));
    });
    const end = () => {
      if (!start) return; start = null;
      const s = cur.map(([r, c]) => grid[r][c]).join(''), rv = [...s].reverse().join('');
      const x = s.length > 1 && words.find(x => !found.includes(x.w) && (x.w === s || x.w === rv));
      if (x) {
        found.push(x.w); if (persist) store.set(SK, JSON.stringify(found));
        mark(x.w, cur); cur = []; update();
      } else clearSel();
    };
    gridEl.addEventListener('pointerup', end);
    gridEl.addEventListener('pointercancel', end);
  }

  // ---------- Heardle propio ----------
  let hStop = null;
  function stopHeardle() { if (hStop) { hStop(); hStop = null; } }
  function startHeardle(d, persist, onDone) {
    const T = Array.isArray(d.tiempos) && d.tiempos.length ? d.tiempos : [1, 2, 3, 5, 10];
    const MAX = T.length, FULL = T[MAX - 1], START = +d.inicio || 0;
    const SK = `adviento_${YEAR}_heardle_${d.dia}`;
    const clean = s => norm(String(s || '')).replace(/[^A-ZÑ0-9]/g, '');
    const art = d.artista || '', title = d.respuesta;
    const accepted = new Set([title, `${title} ${art}`, `${art} ${title}`, ...(d.aceptar || [])].map(clean).filter(Boolean));
    let guesses = [];
    if (persist) { try { guesses = JSON.parse(store.get(SK)) || []; } catch {} }
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    const won = () => guesses.length > 0 && !!guesses[guesses.length - 1].ok;
    const over = () => won() || guesses.length >= MAX;
    const limit = () => T[Math.min(guesses.length, MAX - 1)];

    const audio = new Audio();
    audio.preload = 'auto'; audio.setAttribute('playsinline', '');
    audio.onerror = () => toast('No se ha podido cargar el audio');
    audio.src = d.audio;

    const root = $('m-heardle'); root.innerHTML = '';
    const bar = el('div', 'hb'), allow = el('div', 'ha'), prog = el('div', 'hp');
    bar.append(allow, prog);
    T.slice(0, -1).forEach(t => { const m = el('i'); m.style.left = (t / FULL * 100) + '%'; bar.appendChild(m); });
    const play = el('button', 'hplay', '▶'); play.type = 'button'; play.setAttribute('aria-label', 'Reproducir');
    const info = el('p', 'hinfo'), list = el('div', 'hl'), form = el('div', 'hf');
    const input = el('input'); input.type = 'text'; input.placeholder = 'Escribe la canción…';
    input.autocomplete = 'off'; input.setAttribute('autocapitalize', 'off'); input.setAttribute('enterkeyhint', 'send');
    const opts = new Set((d.canciones || []).map(String));
    if (opts.size) {
      opts.add(art ? `${title} - ${art}` : title);
      const dl = document.createElement('datalist'); dl.id = 'hl-list';
      [...opts].sort((x, y) => x.localeCompare(y, 'es')).forEach(o => { const op = document.createElement('option'); op.value = o; dl.appendChild(op); });
      input.setAttribute('list', 'hl-list'); form.appendChild(dl);
    }
    const row = el('div', 'row');
    const guessBtn = el('button', 'hg', 'Adivinar'), skip = el('button', 'hs');
    guessBtn.type = skip.type = 'button';
    row.append(skip, guessBtn); form.append(input, row);
    root.append(bar, play, info, list, form);

    let raf = 0;
    function bars() {
      const done = over(), dur = audio.duration;
      const scale = done ? (dur && isFinite(dur) ? dur : FULL) : FULL, base = done ? 0 : START;
      allow.style.width = done ? '100%' : (limit() / FULL * 100) + '%';
      prog.style.width = Math.min(100, Math.max(0, (audio.currentTime - base) / scale * 100)) + '%';
    }
    function loop() {
      if (!over() && audio.currentTime >= START + limit()) { audio.pause(); audio.currentTime = START; bars(); return; }
      bars(); raf = requestAnimationFrame(loop);
    }
    audio.onplay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); play.textContent = '⏸'; };
    audio.onpause = audio.onended = () => { cancelAnimationFrame(raf); play.textContent = '▶'; bars(); };
    play.onclick = () => {
      if (!audio.paused) { audio.pause(); audio.currentTime = over() ? 0 : START; return; }
      audio.currentTime = over() ? 0 : START;
      audio.play().catch(() => toast('No se puede reproducir el audio'));
    };

    function render() {
      const done = over();
      root.classList.toggle('hd', done);
      list.innerHTML = '';
      for (let i = 0; i < MAX; i++) {
        const g = guesses[i];
        const r = el('div', 'hr' + (g ? (g.ok ? ' ok' : g.s ? ' sk' : ' no') : ''));
        r.append(el('span', 't', T[i] + 's'), el('span', 'v', g ? (g.s ? 'Saltado' : g.v) : ''));
        list.appendChild(r);
      }
      form.hidden = done;
      info.textContent = done ? 'Ya puedes escuchar la canción completa 🎧' : `Fragmento de ${limit()} s · intento ${guesses.length + 1} de ${MAX}`;
      skip.textContent = guesses.length >= MAX - 1 ? 'Rendirme' : `Saltar (+${T[guesses.length + 1] - limit()} s)`;
      bars();
    }
    function add(entry) {
      audio.pause(); audio.currentTime = START;
      guesses.push(entry);
      if (persist) store.set(SK, JSON.stringify(guesses));
      render();
      if (over()) setTimeout(() => onDone(won()), 400);
    }
    guessBtn.onclick = () => {
      const v = input.value.trim();
      if (!v) return toast('Escribe una canción');
      input.value = ''; add({ v, ok: accepted.has(clean(v)) });
    };
    skip.onclick = () => add({ s: 1 });
    input.onkeydown = e => { if (e.key === 'Enter') guessBtn.onclick(); };

    hStop = () => {
      cancelAnimationFrame(raf);
      audio.onplay = audio.onpause = audio.onended = audio.onerror = null;
      audio.pause(); audio.removeAttribute('src'); audio.load();
      root.innerHTML = ''; root.classList.remove('hd');
    };
    render();
    if (over()) onDone(won());
  }

  // --- Preguntas sobre ti (tipo "preguntas"): N puntos por acierto, una sola vez ---
  function startPreguntas(d, persist, finish) {
    const root = $('m-game'); root.innerHTML = '';
    const qs = d.preguntas, PTS = +d.puntosPregunta || 10, SK = `adviento_${YEAR}_preg_${d.dia}`;
    let ans = [];
    if (persist) { try { ans = JSON.parse(store.get(SK)) || []; } catch {} }
    if (!Array.isArray(ans)) ans = [];
    ans = ans.slice(0, qs.length);
    const hits = () => ans.reduce((n, a, i) => n + (a === qs[i].correcta ? 1 : 0), 0);
    function paint(review) {
      root.innerHTML = '';
      if (ans.length >= qs.length && !review) {
        const box = mk('div', 'gres');
        box.append(mk('b', null, `⭐ ${hits() * PTS} puntos`), mk('span', null, `${hits()} de ${qs.length} aciertos · Sumados a tu monedero 🎁`));
        root.appendChild(box);
        finish('');
        return;
      }
      finish(null);
      const qi = review ? ans.length - 1 : ans.length, q = qs[qi];
      const hud = mk('div', 'ghud');
      hud.append(mk('span', null, `Pregunta ${qi + 1} de ${qs.length}`), mk('span', null, `⭐ ${hits() * PTS}`));
      root.append(hud, mk('p', 'qq', q.pregunta));
      const box = mk('div', 'qo');
      q.opciones.forEach((o, i) => {
        const b = mk('button', 'qb', o); b.type = 'button';
        if (review) {
          b.disabled = true;
          if (i === q.correcta) b.classList.add('ok'); else if (i === ans[qi]) b.classList.add('no');
        } else b.onclick = () => {
          ans.push(i);
          if (persist) store.set(SK, JSON.stringify(ans));
          store.set(PK(d.dia), String(hits() * PTS));   // se sobrescribe: nunca suma dos veces
          updatePuntos(); paint(true);
        };
        box.appendChild(b);
      });
      root.appendChild(box);
      if (review) {
        const ok = ans[qi] === q.correcta;
        root.appendChild(mk('p', 'qf ' + (ok ? 'ok' : 'no'), (ok ? `¡Correcto! +${PTS} ⭐` : 'Casi… 0 puntos 😅') + (q.explicacion ? '\n' + q.explicacion : '')));
        const nx = mk('button', 'gbtn', ans.length >= qs.length ? 'Ver resultado' : 'Siguiente'); nx.type = 'button';
        nx.onclick = () => paint(false);
        root.appendChild(nx);
      }
    }
    paint(false);
  }

  function showModal(d, persist) {
    const isW = d.tipo === 'wordle' && !!d.palabra;
    const isH = d.tipo === 'heardle' && !!d.audio && !!d.respuesta;
    const isG = d.tipo === 'patos' || d.tipo === 'dardos' || d.tipo === 'topos' || (d.tipo === 'puzzle' && !!d.imagen) || (d.tipo === 'sopa' && Array.isArray(d.palabras) && d.palabras.length > 0) || (d.tipo === 'preguntas' && Array.isArray(d.preguntas) && d.preguntas.length > 0);
    $('m-tipo').textContent = `${ICON[d.tipo] || '✨'} ${LABEL[d.tipo] || 'Sorpresa'} · Día ${d.dia}`;
    $('m-titulo').textContent = d.titulo || '';
    $('m-msg').textContent = d.mensaje || '';
    const img = $('m-img');
    img.onerror = null; img.removeAttribute('src'); img.hidden = true;   // limpiar la imagen anterior
    if (d.imagen && !d.video && d.tipo !== 'puzzle') { img.onerror = () => { img.hidden = true; }; img.onload = () => { img.hidden = false; }; img.src = d.imagen; }
    const vid = $('m-video'); vid.innerHTML = ''; vid.hidden = !d.video;
    if (d.video) vid.appendChild(buildVideo(d));
    stopWordle(); stopHeardle(); stopGame();
    $('m-game').hidden = !isG;
    const hh = $('m-heardle'); hh.innerHTML = ''; hh.hidden = !isH;
    const w = $('m-wordle'), fin = $('m-final'), a = $('m-link');
    w.innerHTML = ''; w.hidden = !isW; fin.hidden = true; fin.textContent = '';
    if (d.enlaceUrl && !isW && !isH && !isG) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
    else { a.removeAttribute('href'); a.textContent = ''; a.hidden = true; }
    if (isW) startWordle(d, persist, ok => {
      const t = (ok ? '' : `La palabra era ${d.palabra.toUpperCase()}.\n\n`) + (ok ? (d.mensajeAcierto || d.mensajeFinal || '¡Lo has conseguido! 💛') : (d.mensajeFallo || d.mensajeFinal || ''));
      fin.textContent = t.trim(); fin.hidden = !t.trim();
      if (d.enlaceUrl) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
    });
    if (isH) startHeardle(d, persist, ok => {
      const t = (ok ? '¡Correcto! 🎉' : `Era "${d.respuesta}"${d.artista ? ' de ' + d.artista : ''}.`) + '\n\n' + ((ok ? d.mensajeAcierto : d.mensajeFallo) || d.mensajeFinal || '');
      fin.textContent = t.trim(); fin.hidden = !t.trim();
      if (d.enlaceUrl) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
    });
    if (isG) {
      const finish = extra => {
        if (extra === null) { fin.hidden = true; fin.textContent = ''; a.hidden = true; return; }
        const t = [extra, d.mensajeFinal].filter(Boolean).join('\n\n');
        fin.textContent = t; fin.hidden = !t;
        if (d.enlaceUrl) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
      };
      if (d.tipo === 'patos') pointsGame(d, persist, buildPatos(d), finish, '🎣 ¡A pescar!');
      else if (d.tipo === 'dardos') pointsGame(d, persist, buildDardos(d), finish, '🎯 ¡A lanzar!');
      else if (d.tipo === 'topos') pointsGame(d, persist, buildTopos(d), finish, '🔨 ¡A darles!');
      else if (d.tipo === 'puzzle') startPuzzle(d, persist, finish);
      else if (d.tipo === 'preguntas') startPreguntas(d, persist, finish);
      else startSopa(d, persist, finish);
    }
    $('modal').hidden = false;
    $('modal').querySelector('.sheet').scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() { $('modal').hidden = true; document.body.style.overflow = ''; $('m-video').innerHTML = ''; stopWordle(); stopHeardle(); stopGame(); }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  let tt;
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2200); }

  // Cuenta atrás: hasta el 1 de diciembre, o hasta la siguiente puerta
  const blocks = (s, units) => units.map(([l, v]) => {
    const x = Math.floor(s / v); s -= x * v;
    return `<div><b>${String(x).padStart(2, '0')}</b><span>${l}</span></div>`;
  }).join('');
  function tick() {
    const m = maxDay();
    if (m !== lastMax) render();   // cambio de día: desbloquea la puerta nueva
    if (m >= TOTAL) return;
    const target = new Date(YEAR, 11, m === 0 ? 1 : m + 1);
    const s = Math.max(0, Math.floor((target - now()) / 1000));
    if (m === 0) {
      $('cd').innerHTML = blocks(s, [['días', 86400], ['horas', 3600], ['min', 60], ['seg', 1]]);
    } else {
      $('sig-txt').textContent = `La puerta ${m + 1} se abre en`;
      $('cd2').innerHTML = blocks(s, [['horas', 3600], ['min', 60], ['seg', 1]]);
    }
  }

  // Vista previa oculta: ?preview=1 o 5 toques seguidos en el título
  function syncPreviewUI() {
    $('pv').hidden = store.get(UI_KEY) !== '1';
    $('pv-sw').checked = previewOn;
  }
  let taps = 0, tapT;
  $('titulo').addEventListener('click', () => {
    taps++; clearTimeout(tapT); tapT = setTimeout(() => (taps = 0), 1500);
    if (taps >= 5) { taps = 0; store.set(UI_KEY, '1'); syncPreviewUI(); }
  });
  $('pv-sw').onchange = e => { previewOn = e.target.checked; render(); };
  $('pv-x').onclick = () => { store.del(UI_KEY); previewOn = false; syncPreviewUI(); render(); };

  // Abrir todas: marca como abiertas todas las puertas con listo != false (solo para pruebas)
  $('pv-all').onclick = () => {
    dias.forEach(d => { if (isReady(d)) store.set(K(d.dia), '1'); });
    previewOn = true; syncPreviewUI(); render(); toast('Todas abiertas (modo prueba)');
  };
  $('pv-reset').onclick = () => {
    for (let n = 1; n <= TOTAL; n++) { store.del(K(n)); store.del(`adviento_${YEAR}_pv_pts_${n}`); }
    store.del(`adviento_${YEAR}_pv_canjes`);
    render(); toast('Progreso reiniciado');
  };

  $('puntos').onclick = showTienda;
  $('cerrar').onclick = closeModal;
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); tick(); } });

  (async () => {
    syncPreviewUI();
    [dias, recompensas] = await Promise.all([loadData(), loadRecompensas()]);
    render(); tick();
    setInterval(tick, 1000);
    const reload = async () => { [dias, recompensas] = await Promise.all([loadData(), loadRecompensas()]); render(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
  })();

  // Decoración: luces y nieve
  (function decor() {
    const cols = ['#e5384f', '#f2c46d', '#3fae7a', '#6ab6f0'], L = $('lights');
    for (let i = 0; i < 16; i++) { const b = document.createElement('i'); b.style.background = cols[i % 4]; b.style.animationDelay = (i % 5) * 0.45 + 's'; b.style.boxShadow = `0 0 8px ${cols[i % 4]}`; L.appendChild(b); }
    const S = $('snow');
    for (let i = 0; i < 26; i++) {
      const f = document.createElement('i'); f.textContent = '❄';
      f.style.left = Math.random() * 100 + '%'; f.style.fontSize = 8 + Math.random() * 10 + 'px';
      f.style.animationDuration = 9 + Math.random() * 10 + 's'; f.style.animationDelay = -Math.random() * 18 + 's';
      f.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px'); S.appendChild(f);
    }
  })();

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
