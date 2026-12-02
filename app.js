(() => {
  const YEAR = 2026, TOTAL = 24;
  const K = d => `adviento_${YEAR}_dia_${d}`;
  const UI_KEY = `adviento_${YEAR}_preview_ui`, CACHE_KEY = `adviento_${YEAR}_dias_cache`;
  const $ = id => document.getElementById(id);
  const ICON = { carta: '💌', vale: '🎟️', recuerdo: '📸', reto: '🎯', video: '🎬', wordle: '🔤' };
  const LABEL = { carta: 'Carta', vale: 'Vale', recuerdo: 'Recuerdo', reto: 'Reto', video: 'Vídeo', wordle: 'Wordle' };
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: k => { try { localStorage.removeItem(k); } catch {} }
  };

  let dias = [], previewOn = false, clockOffset = 0;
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

  function showModal(d, persist) {
    const isW = d.tipo === 'wordle' && !!d.palabra;
    $('m-tipo').textContent = `${ICON[d.tipo] || '✨'} ${LABEL[d.tipo] || 'Sorpresa'} · Día ${d.dia}`;
    $('m-titulo').textContent = d.titulo || '';
    $('m-msg').textContent = d.mensaje || '';
    const img = $('m-img');
    img.onerror = null; img.removeAttribute('src'); img.hidden = true;   // limpiar la imagen anterior
    if (d.imagen && !d.video) { img.onerror = () => { img.hidden = true; }; img.onload = () => { img.hidden = false; }; img.src = d.imagen; }
    const vid = $('m-video'); vid.innerHTML = ''; vid.hidden = !d.video;
    if (d.video) vid.appendChild(buildVideo(d));
    stopWordle();
    const w = $('m-wordle'), fin = $('m-final'), a = $('m-link');
    w.innerHTML = ''; w.hidden = !isW; fin.hidden = true; fin.textContent = '';
    if (d.enlaceUrl && !isW) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
    else { a.removeAttribute('href'); a.textContent = ''; a.hidden = true; }
    if (isW) startWordle(d, persist, ok => {
      const t = (ok ? '' : `La palabra era ${d.palabra.toUpperCase()}.\n\n`) + (d.mensajeFinal || (ok ? '¡Lo has conseguido! 💛' : ''));
      fin.textContent = t.trim(); fin.hidden = !t.trim();
      if (d.enlaceUrl) { a.href = d.enlaceUrl; a.textContent = d.enlaceTexto || 'Abrir enlace'; a.hidden = false; }
    });
    $('modal').hidden = false;
    $('modal').querySelector('.sheet').scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() { $('modal').hidden = true; document.body.style.overflow = ''; $('m-video').innerHTML = ''; stopWordle(); }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  let tt;
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2200); }

  // Cuenta atrás hasta el 1 de diciembre
  function tick() {
    if (maxDay() > 0) { if (!$('cuentaatras').hidden) render(); return; }
    let s = Math.max(0, Math.floor((new Date(YEAR, 11, 1) - now()) / 1000));
    const p = [['días', 86400], ['horas', 3600], ['min', 60], ['seg', 1]].map(([l, v]) => {
      const x = Math.floor(s / v); s -= x * v;
      return `<div><b>${String(x).padStart(2, '0')}</b><span>${l}</span></div>`;
    });
    $('cd').innerHTML = p.join('');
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
    for (let n = 1; n <= TOTAL; n++) store.del(K(n));
    render(); toast('Progreso reiniciado');
  };

  $('cerrar').onclick = closeModal;
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); tick(); } });

  (async () => {
    syncPreviewUI();
    dias = await loadData();
    render(); tick();
    setInterval(tick, 1000);
    const reload = async () => { dias = await loadData(); render(); };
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
