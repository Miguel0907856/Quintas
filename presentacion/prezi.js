'use strict';
// Modo presentación: un solo lienzo ("mundo") y una cámara (translate + scale) que viaja entre pasos.
// Datos: ./datos/estudios.json y ./media/arquitectura/arquitectura.json.
(() => {
  const $ = id => document.getElementById(id);
  const view = $('pz-view'), world = $('pz-world');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const num = (v, d) => new Intl.NumberFormat('es-MX', {minimumFractionDigits: d, maximumFractionDigits: d}).format(v);
  const svgNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent, svg) => {
    const n = svg ? document.createElementNS(svgNS, tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else n.setAttribute(k, v);
    }
    parent?.append(n);
    return n;
  };
  const ARQ = './media/arquitectura/';
  let estudios = [], modelos = [], steps = [], cur = 0, overview = false, portrait = null, bounds = [0, 0, 1, 1], countRaf;

  // ---------- Climograma (mismo diseño que el capítulo territorial)
  function climograma(c) {
    const W = 640, H = 420, L = 46, R = 46, T = 24, B = 40, iw = W - L - R, ih = H - T - B, bw = iw / 12;
    const x = i => L + bw * i + bw / 2, yr = v => T + ih - v / 180 * ih, yt = v => T + ih - (v + 5) / 35 * ih;
    const s = el('svg', {viewBox: `0 0 ${W} ${H}`, class: 'climo', role: 'img', 'aria-label': 'Climograma de Otinapa, normal 1991–2020'}, null, true);
    for (const t of [0, 10, 20, 30]) {
      el('line', {x1: L, x2: W - R, y1: yt(t), y2: yt(t), class: 'grid'}, s, true);
      el('text', {x: L - 8, y: yt(t) + 4, 'text-anchor': 'end', class: 'ax', text: t + '°'}, s, true);
    }
    for (const r of [0, 50, 100, 150]) el('text', {x: W - R + 8, y: yr(r) + 4, class: 'ax', text: r}, s, true);
    el('text', {x: W - R + 8, y: T - 8, class: 'ax', text: 'mm'}, s, true);
    const g = el('g', {class: 'bars'}, s, true);
    c.lluvia.forEach((v, i) => {
      const b = el('rect', {x: x(i) - bw * .3, width: bw * .6, y: yr(v), height: yr(0) - yr(v), rx: 2}, g, true);
      b.style.transitionDelay = (900 + i * 55) + 'ms';
      el('text', {x: x(i), y: H - 14, 'text-anchor': 'middle', class: 'ax', text: c.meses[i][0] + c.meses[i].slice(1, 3).toLowerCase()}, s, true);
    });
    const line = (vals, cls) => el('path', {d: vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + yt(v).toFixed(1)).join(' '), class: 'tline ' + cls, pathLength: 1}, s, true);
    line(c.tmax, 'tmax'); line(c.tmin, 'tmin'); line(c.tmed, 'tmed');
    c.tmed.forEach((v, i) => el('circle', {cx: x(i), cy: yt(v), r: 3.2, class: 'tdot'}, s, true));
    return s;
  }

  // ---------- Construcción del lienzo
  const place = (n, x, y, w, h) => { Object.assign(n.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'}); return [x, y, w, h]; };
  const lazyImg = (parent, full, thumb, alt = '') => {
    const i = el('img', {alt, decoding: 'async'}, parent);
    i.dataset.full = full; if (thumb) i.dataset.thumb = thumb;
    i.onload = () => i.classList.add('ok');
    return i;
  };
  const load = (img, full = true) => {
    const want = full ? img.dataset.full : (img.dataset.thumb || img.dataset.full);
    if (!want || img.dataset.cur === want || (img.dataset.cur === img.dataset.full)) return;
    img.dataset.cur = want; img.src = want;
  };

  function build() {
    portrait = innerWidth < innerHeight * .9;
    document.body.classList.toggle('portrait', portrait);
    world.replaceChildren(); steps = [];
    const CW = portrait ? 1000 : 1600, CH = portrait ? 1700 : 900, G = 140, TH = 360;
    const add = (box, extra = {}) => { steps.push({box, imgs: [], thumbs: [], ...extra}); return steps.length - 1; };

    // 1. Portada
    const cov = el('section', {class: 'pz pz-cover', 'data-step': 0}, world);
    const cbox = place(cov, 0, 0, CW, CH);
    const ct = el('div', {}, cov);
    el('img', {class: 'logo', src: './media/logo-circular.png', alt: ''}, ct);
    el('h1', {text: 'Quintas de Otinapa'}, ct);
    el('p', {text: 'Análisis territorial, modelos de cabaña y disponibilidad de lotes en un solo recorrido.'}, ct);
    const cm = lazyImg(el('div', {style: 'align-self:stretch;position:relative;min-height:0'}, cov), './media/estudios/09-plan-maestro.webp', null, 'Plan maestro sobre el predio');
    cm.className = 'map ok';
    add(cbox, {imgs: [cm]});

    // 2. Marco Territorio
    const FX = CW + 900, FY = 0, cols = 3, rows = Math.ceil(estudios.length / cols);
    const tw = cols * CW + (cols - 1) * G, th = TH + rows * CH + (rows - 1) * G;
    const tf = el('section', {class: 'pz pz-frame'}, world);
    const tbox = place(tf, FX, FY, tw, th);
    el('p', {text: 'Datos del predio'}, tf); el('h2', {text: 'Análisis territorial'}, tf);
    const tStep = add([FX - G, FY - G, tw + 2 * G, th + 2 * G]);
    tf.dataset.step = tStep;
    estudios.forEach((e, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      const card = el('article', {class: 'pz pz-study'}, world);
      const box = place(card, FX + c * (CW + G), FY + TH + r * (CH + G), CW, CH);
      const t = el('div', {class: 'txt'}, card);
      el('p', {class: 'num', text: e.id}, t);
      el('h3', {text: e.titulo}, t);
      const fig = el('p', {class: 'fig', text: num(e.cifra.valor, e.cifra.decimales || 0) + (e.cifra.sufijo || '')}, t);
      el('p', {class: 'figtxt', text: e.cifra_texto}, t);
      el('p', {class: 'frase', text: e.frase}, t);
      const ul = el('ul', {}, t);
      if (e.leyenda) for (const it of e.leyenda) {
        const li = el('li', {}, ul); el('i', {style: 'background:' + it.color}, li);
        el('span', {text: it.etiqueta}, li); el('b', {text: it.pct != null ? num(it.pct, 1) + ' %' : num(it.ha, 2) + ' ha'}, li);
      } else if (e.climograma) {
        ul.innerHTML = '<li><i class="ln tmax"></i><span>Temperatura máxima</span><b></b></li><li><i class="ln tmed"></i><span>Temperatura media</span><b></b></li><li><i class="ln tmin"></i><span>Temperatura mínima</span><b></b></li><li><i style="background:#8fc1d4"></i><span>Lluvia mensual (mm)</span><b></b></li>';
      }
      el('p', {class: 'src', text: 'Fuente: ' + e.fuente}, t);
      const m = el('div', {class: 'map'}, card);
      const s = {box, fig, cifra: e.cifra, imgs: [], thumbs: []};
      if (e.imagen) { const i = lazyImg(m, './' + e.imagen, null, 'Mapa de ' + e.titulo.toLowerCase()); s.imgs.push(i); steps[tStep].imgs.push(i); }
      if (e.climograma) { s.climo = climograma(e.climograma); m.append(s.climo); }
      card.dataset.step = steps.length; steps.push(s);
    });

    // 3. Marco Modelos
    const MW = CW, MH = portrait ? 1400 : 1000, IW = portrait ? 1000 : 1200, IH = Math.round(IW * .625), MX = FX, MY = FY + th + 900;
    let mw = 0;
    const mf = el('section', {class: 'pz pz-frame'}, world);
    el('p', {text: 'Arquitectura'}, mf); el('h2', {text: 'Modelos de cabaña'}, mf);
    const mStep = add([0, 0, 1, 1]); mf.dataset.step = mStep;
    modelos.forEach((mo, r) => {
      const y = MY + TH + r * (MH + G);
      const card = el('article', {class: 'pz pz-img pz-model'}, world);
      const box = place(card, MX, y, MW, MH);
      const port = mo.portada || mo.imagenes[0]?.archivo;
      const thumb = (mo.imagenes.find(i => i.archivo === port) || {}).miniatura;
      const ci = lazyImg(card, ARQ + port, thumb ? ARQ + thumb : null, mo.nombre);
      el('div', {class: 'name', html: `<small>${String(r + 1).padStart(2, '0')} · Modelo</small>`}, card).append(mo.nombre);
      card.dataset.step = steps.length; steps.push({box, imgs: [ci], thumbs: []});
      steps[mStep].thumbs.push(ci);
      let x = MX + MW + G;
      for (const im of mo.imagenes.filter(i => i.archivo !== port)) {
        const b = el('div', {class: 'pz pz-img'}, world);
        const bx = place(b, x, y + (MH - IH) / 2, IW, IH);
        const ii = lazyImg(b, ARQ + im.archivo, im.miniatura ? ARQ + im.miniatura : null, mo.nombre);
        b.dataset.step = steps.length; steps.push({box: bx, imgs: [ii], thumbs: []});
        x += IW + G / 2;
      }
      mw = Math.max(mw, x - MX);
    });
    const mh = TH + modelos.length * (MH + G);
    place(mf, MX, MY, mw, mh);
    steps[mStep].box = [MX - G, MY - G, Math.min(mw, portrait ? MW * 1.6 : MW * 3) + 2 * G, mh + 2 * G];

    // 4. Visor
    const VX = FX + tw + 900, vis = el('section', {class: 'pz pz-visor'}, world);
    const vbox = place(vis, VX, FY + TH, CW, CH);
    el('p', {text: 'Disponibilidad en vivo'}, vis).style.color = 'var(--green)';
    el('h3', {text: 'Visor de lotes'}, vis);
    el('p', {text: 'Consulta los 789 lotes, su ubicación en el predio y su estado actual.'}, vis);
    el('a', {href: '../index.html?modo=asesor', target: '_blank', rel: 'noopener', text: 'Abrir visor de lotes'}, vis);
    vis.dataset.step = steps.length; steps.push({box: vbox, imgs: [], thumbs: []});

    const all = [cbox, tbox, [MX, MY, mw, mh], vbox];
    const x0 = Math.min(...all.map(b => b[0])), y0 = Math.min(...all.map(b => b[1]));
    const x1 = Math.max(...all.map(b => b[0] + b[2])), y1 = Math.max(...all.map(b => b[1] + b[3]));
    bounds = [x0 - 300, y0 - 300, x1 - x0 + 600, y1 - y0 + 600];
    Object.assign(world.style, {width: x1 + 'px', height: y1 + 'px'});
  }

  // ---------- Cámara
  function camera([x, y, w, h], pad = .9, instant = false) {
    const vw = innerWidth, vh = innerHeight, s = Math.min(vw * pad / w, vh * pad / h);
    const tx = vw / 2 - (x + w / 2) * s, ty = vh / 2 - (y + h / 2) * s;
    document.body.classList.toggle('pz-instant', instant || calm);
    world.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${s.toFixed(5)})`;
  }
  function countUp(node, {valor, decimales = 0, sufijo = ''}) {
    cancelAnimationFrame(countRaf);
    if (calm) { node.textContent = num(valor, decimales) + sufijo; return; }
    const t0 = performance.now() + 450;
    const f = now => { const p = Math.max(0, Math.min(1, (now - t0) / 1100)), e = 1 - Math.pow(1 - p, 3);
      node.textContent = num(valor * e, decimales) + sufijo; if (p < 1) countRaf = requestAnimationFrame(f); };
    countRaf = requestAnimationFrame(f);
  }
  function go(i, instant = false) {
    cur = Math.max(0, Math.min(steps.length - 1, i));
    overview = false;
    const s = steps[cur];
    s.imgs.forEach(im => load(im, true)); s.thumbs.forEach(im => load(im, false));
    const n = steps[cur + 1]; if (n) { n.imgs.forEach(im => load(im, true)); n.thumbs.forEach(im => load(im, false)); }
    camera(s.box, .9, instant);
    if (s.fig) countUp(s.fig, s.cifra);
    if (s.climo) { s.climo.classList.remove('drawn'); setTimeout(() => s.climo.classList.add('drawn'), calm ? 0 : 700); }
    $('pz-count').textContent = (cur + 1) + ' / ' + steps.length;
    $('pz-fill').style.width = ((cur + 1) / steps.length * 100) + '%';
    history.replaceState(null, '', '#paso-' + (cur + 1));
  }
  function showOverview() {
    overview = true;
    steps.forEach(s => s.thumbs.forEach(im => load(im, false)));
    camera(bounds, .96);
  }
  const next = () => { hint(); overview ? go(cur) : go(cur + 1); };
  const prev = () => { hint(); overview ? go(cur) : go(cur - 1); };
  const hint = () => $('pz-hint').classList.add('off');

  // ---------- Controles
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key) && !e.target.closest?.('a,button')) { next(); e.preventDefault(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { prev(); e.preventDefault(); }
    else if (e.key === 'Escape' || e.key === 'o' || e.key === 'O') { overview ? go(cur) : showOverview(); hint(); }
    else if (e.key === 'Home') go(0); else if (e.key === 'End') go(steps.length - 1);
  });
  let swiped = false;
  view.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (e.target.closest('a,button')) return;
    if (overview) { const t = e.target.closest('[data-step]'); go(t ? +t.dataset.step : cur); hint(); return; }
    next();
  });
  $('pz-ov').onclick = () => { overview ? go(cur) : showOverview(); hint(); };
  let t0 = null;
  view.addEventListener('touchstart', e => { t0 = e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null; }, {passive: true});
  view.addEventListener('touchend', e => {
    if (!t0) return; const p = e.changedTouches[0], dx = p.clientX - t0.x, dy = p.clientY - t0.y; t0 = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 45) return;
    swiped = true; setTimeout(() => { swiped = false; }, 400);
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    d < 0 ? next() : prev();
  }, {passive: true});
  let wheelLock = 0;
  view.addEventListener('wheel', e => {
    e.preventDefault();
    const now = performance.now(); if (now < wheelLock || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 25) return;
    wheelLock = now + 900; (e.deltaY || e.deltaX) > 0 ? next() : prev();
  }, {passive: false});
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
    const p = innerWidth < innerHeight * .9;
    if (p !== portrait) build();
    overview ? camera(bounds, .96, true) : go(cur, true);
  }, 150); });

  // ---------- Inicio
  Promise.all([
    fetch('./datos/estudios.json').then(r => r.json()),
    fetch(ARQ + 'arquitectura.json').then(r => r.ok ? r.json() : {modelos: []}).catch(() => ({modelos: []})),
  ]).then(([d, a]) => {
    estudios = d.estudios || [];
    modelos = (a.modelos || []).filter(m => m.imagenes && m.imagenes.length);
    build();
    const h = /#paso-(\d+)/.exec(location.hash);
    go(h ? +h[1] - 1 : 0, true);
  }).catch(() => {
    world.innerHTML = '<p style="position:absolute;left:40px;top:40px;font-size:20px">No se pudieron cargar los datos. <a href="./index.html" style="color:#d4e1bd">Volver al recorrido</a></p>';
  });
})();
