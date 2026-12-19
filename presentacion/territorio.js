'use strict';
// Capítulo "Análisis territorial", galería de arquitectura y visor incrustado.
// Todas las cifras salen de ./datos/estudios.json (generado desde ArcGIS Pro y datos SMN).
(() => {
  const $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const num = (v, d) => new Intl.NumberFormat('es-MX', {minimumFractionDigits: d, maximumFractionDigits: d}).format(v);
  const svgNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, ns) => {
    const n = ns ? document.createElementNS(svgNS, tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };

  // ---------- Análisis territorial
  const section = $('territorio');
  let data, current = -1, started = false, countFrame;

  function countUp(node, cifra) {
    cancelAnimationFrame(countFrame);
    const {valor, decimales = 0, sufijo = ''} = cifra;
    if (calm) { node.textContent = num(valor, decimales) + sufijo; return; }
    const t0 = performance.now(), dur = 1100;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      node.textContent = num(valor * e, decimales) + sufijo;
      if (p < 1) countFrame = requestAnimationFrame(step);
    };
    countFrame = requestAnimationFrame(step);
  }

  function climograma(c) {
    const W = 640, H = 420, L = 46, R = 46, T = 24, B = 40;
    const iw = W - L - R, ih = H - T - B, bw = iw / 12;
    const rMax = 180, tMin = -5, tMax = 30;
    const x = i => L + bw * i + bw / 2;
    const yr = v => T + ih - v / rMax * ih;
    const yt = v => T + ih - (v - tMin) / (tMax - tMin) * ih;
    const svg = el('svg', {viewBox: `0 0 ${W} ${H}`, class: 'climo', role: 'img',
      'aria-label': 'Climograma de Otinapa: temperatura máxima, media y mínima mensual y lluvia mensual, normal 1991–2020'}, true);
    for (const t of [0, 10, 20, 30]) {
      svg.append(el('line', {x1: L, x2: W - R, y1: yt(t), y2: yt(t), class: 'grid'}, true));
      const tx = el('text', {x: L - 8, y: yt(t) + 4, 'text-anchor': 'end', class: 'ax'}, true); tx.textContent = t + '°'; svg.append(tx);
    }
    for (const r of [0, 50, 100, 150]) {
      const tx = el('text', {x: W - R + 8, y: yr(r) + 4, class: 'ax'}, true); tx.textContent = r; svg.append(tx);
    }
    const u1 = el('text', {x: L - 8, y: T - 8, 'text-anchor': 'end', class: 'ax'}, true); u1.textContent = '°C'; svg.append(u1);
    const u2 = el('text', {x: W - R + 8, y: T - 8, class: 'ax'}, true); u2.textContent = 'mm'; svg.append(u2);
    const bars = el('g', {class: 'bars'}, true);
    c.lluvia.forEach((v, i) => {
      const b = el('rect', {x: x(i) - bw * .3, width: bw * .6, y: yr(v), height: yr(0) - yr(v), rx: 2}, true);
      b.style.transitionDelay = (900 + i * 55) + 'ms';
      const tt = el('title', {}, true); tt.textContent = `${c.meses[i]}: ${num(v, 1)} mm`; b.append(tt);
      bars.append(b);
      const m = el('text', {x: x(i), y: H - 14, 'text-anchor': 'middle', class: 'ax'}, true); m.textContent = c.meses[i][0] + c.meses[i].slice(1).toLowerCase(); svg.append(m);
    });
    svg.append(bars);
    const line = (vals, cls) => {
      const p = el('path', {d: vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + yt(v).toFixed(1)).join(' '), class: 'tline ' + cls, pathLength: 1}, true);
      svg.append(p);
    };
    line(c.tmax, 'tmax'); line(c.tmin, 'tmin'); line(c.tmed, 'tmed');
    c.tmed.forEach((v, i) => {
      const d = el('circle', {cx: x(i), cy: yt(v), r: 3.2, class: 'tdot'}, true);
      const tt = el('title', {}, true); tt.textContent = `${c.meses[i]}: media ${num(v, 1)} °C · máx ${num(c.tmax[i], 1)} · mín ${num(c.tmin[i], 1)}`;
      d.append(tt); svg.append(d);
    });
    return svg;
  }

  function lotsOverlay(est) {
    const svg = el('svg', {viewBox: data.viewBox, class: 'lots-over', 'aria-label': 'Lotes con pendiente media mayor a 15 %'}, true);
    const tip = $('t-tip');
    for (const l of est.lotes_mayor_15) {
      const p = el('path', {d: l.d, tabindex: 0, role: 'button',
        'aria-label': `Manzana ${l.manzana.replace('M-', '')}, lote ${l.lote}: pendiente media ${num(l.pendiente_media_pct, 1)} %`}, true);
      const showTip = () => { tip.textContent = `${l.manzana} · lote ${l.lote} · ${num(l.pendiente_media_pct, 1)} %`; tip.hidden = false; };
      p.addEventListener('pointerenter', showTip); p.addEventListener('focus', showTip);
      p.addEventListener('click', showTip);
      p.addEventListener('pointerleave', () => { tip.hidden = true; }); p.addEventListener('blur', () => { tip.hidden = true; });
      svg.append(p);
    }
    return svg;
  }

  function render(i) {
    if (!data || i === current) return;
    current = i;
    const est = data.estudios[i];
    [...$('t-tabs').children].forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
    // capas del mapa: fundido cruzado sobre el mismo encuadre
    [...$('t-maps').children].forEach((img, j) => {
      if (j === i && img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
      img.classList.toggle('on', j === i);
    });
    const over = $('t-over'); over.replaceChildren(); $('t-tip').hidden = true;
    if (est.lotes_mayor_15) over.append(lotsOverlay(est));
    const climo = $('t-climo');
    climo.replaceChildren();
    $('t-stage').classList.toggle('is-climo', !!est.climograma);
    if (est.climograma) {
      const s = climograma(est.climograma); climo.append(s);
      requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('drawn')));
    }
    const copy = $('t-copy');
    if (!calm) copy.animate([{opacity: 0, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {duration: 520, easing: 'cubic-bezier(.2,.65,.25,1)'});
    $('t-num').textContent = est.id;
    $('terr-titulo').textContent = est.titulo;
    countUp($('t-fig'), est.cifra);
    $('t-figtxt').textContent = est.cifra_texto;
    $('t-frase').textContent = est.frase;
    const ex = $('t-extras'); ex.replaceChildren();
    for (const e of (est.extras || []).slice(0, 3)) {
      const d = el('div'); const s = el('strong'); s.textContent = e.valor; const t = el('span'); t.textContent = e.texto;
      d.append(s, t); ex.append(d);
    }
    const lg = $('t-legend'); lg.replaceChildren();
    if (est.leyenda) {
      const h = el('li', {class: 'lg-title'}); h.textContent = est.leyenda_titulo; lg.append(h);
      for (const it of est.leyenda) {
        const li = el('li'); const sw = el('i'); sw.style.background = it.color;
        const t = el('span'); t.textContent = it.etiqueta;
        const v = el('b'); v.textContent = it.pct != null ? num(it.pct, 1) + ' %' : num(it.ha, 2) + ' ha';
        li.append(sw, t, v); lg.append(li);
      }
    } else if (est.climograma) {
      lg.innerHTML = '<li class="lg-title">Normal 1991–2020</li><li><i class="ln tmax"></i><span>Temperatura máxima</span></li><li><i class="ln tmed"></i><span>Temperatura media</span></li><li><i class="ln tmin"></i><span>Temperatura mínima</span></li><li><i style="background:#8fc1d4"></i><span>Lluvia mensual</span></li>';
    }
    $('t-src').textContent = 'Fuente: ' + est.fuente + (est.nota ? ' ' + est.nota : '');
    $('t-video').hidden = est.slug !== 'hidrologia';
    if ($('t-ndvi-btn')) $('t-ndvi-btn').hidden = est.slug !== 'vegetacion';
    ndvi(false, false);
    $('t-count').textContent = (i + 1) + ' / ' + data.estudios.length;
  }

  // Comparador NDVI 1992 (Landsat 5) vs 2026 (Sentinel-2): mismo encuadre, misma rampa, deslizador vertical.
  const NDVI_LEY = [['#8a6d46', '< 0.15'], ['#b39a5e', '0.15 – 0.20'], ['#c9c27e', '0.20 – 0.25'], ['#8fae6a', '0.25 – 0.30'], ['#4f8a4f', '≥ 0.30']];
  let ndviOn = false, savedLegend = null, savedSrc = '';
  function ndvi(on, restore = true) {
    const box = $('t-ndvi'), btn = $('t-ndvi-btn');
    if (!box || on === ndviOn) return;
    ndviOn = on;
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Volver al mapa de vegetación' : 'Comparar NDVI 1992 · 2026';
    $('t-stage').classList.toggle('is-ndvi', on);
    box.hidden = !on;
    const lg = $('t-legend'), src = $('t-src');
    if (on) {
      box.querySelectorAll('img[data-src]').forEach(im => { im.src = im.dataset.src; delete im.dataset.src; });
      savedLegend = [...lg.childNodes]; savedSrc = src.textContent;
      lg.replaceChildren();
      const h = el('li', {class: 'lg-title'}); h.textContent = 'NDVI (misma escala en ambos años)'; lg.append(h);
      for (const [c, t] of NDVI_LEY) { const li = el('li'); const i = el('i'); i.style.background = c; const s = el('span'); s.textContent = t; li.append(i, s, el('b')); lg.append(li); }
      src.textContent = 'Fuente: NDVI de Landsat 5 TM (14 may 1992) y Sentinel-2 L2A (1 may 2026), recortados al predio y sombreado del MDT. ' +
        'Advertencia: son sensores distintos (resolución de 30 m y 10 m, bandas y calibración diferentes) y ambas escenas son de época seca; ' +
        'la comparación es orientativa, no una medición de cambio. NDVI medio del predio: 0.27 en 1992 y 0.14 en 2026.';
      if (!calm) box.animate([{opacity: 0}, {opacity: 1}], {duration: 500});
    } else {
      if (restore && savedLegend) { lg.replaceChildren(...savedLegend); src.textContent = savedSrc; }
      savedLegend = null;
    }
  }
  $('t-ndvi-btn')?.addEventListener('click', () => ndvi(!ndviOn));
  $('t-ndvi-x')?.addEventListener('input', e => $('t-ndvi').style.setProperty('--x', e.target.value + '%'));

  function start() {
    if (started || !section) return;
    started = true;
    fetch('./datos/estudios.json').then(r => r.json()).then(d => {
      data = d;
      const tabs = $('t-tabs'), maps = $('t-maps');
      d.estudios.forEach((est, i) => {
        const b = el('button', {type: 'button', role: 'tab', 'aria-selected': 'false'});
        b.innerHTML = `<span>${est.id}</span> ${est.titulo}`;
        b.onclick = () => render(i);
        tabs.append(b);
        const img = el('img', {alt: est.imagen ? `Mapa de ${est.titulo.toLowerCase()} del predio` : '', decoding: 'async'});
        if (est.imagen) img.dataset.src = './' + est.imagen;
        maps.append(img);
      });
      render(0);
      // precarga discreta del resto de los mapas
      setTimeout(() => [...maps.children].forEach(img => { if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } }), 1500);
    }).catch(() => { $('t-frase').textContent = 'No se pudieron cargar los estudios.'; });
  }
  const step = s => data && render((current + s + data.estudios.length) % data.estudios.length);
  $('t-prev')?.addEventListener('click', () => step(-1));
  $('t-next')?.addEventListener('click', () => step(1));
  // gesto de deslizar en celular
  let x0 = null;
  $('t-stage')?.addEventListener('touchstart', e => { x0 = e.target.closest('input') ? null : e.touches[0].clientX; }, {passive: true});
  $('t-stage')?.addEventListener('touchend', e => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });
  $('t-video')?.addEventListener('click', () => {
    const v = document.createElement('video');
    v.src = './media/estudios/iber-tr50-v2.mp4'; v.controls = true; v.playsInline = true; v.muted = true;
    window.quintasOpenViewer?.('Simulación hidráulica Iber · tormenta de 50 años (preliminar)', v);
    v.play().catch(() => {});
  });

  // ---------- Galería de arquitectura (manifiesto preparado aparte; se usa cuando exista)
  const gal = $('galeria');
  let galStarted = false, galData = null;
  const pick = (o, ...k) => { for (const key of k) if (o && o[key] != null) return o[key]; };
  function resolve(path, base) {
    if (/^(https?:)?\/\//.test(path)) return path;
    if (/^\.?\/?media\//.test(path)) return './' + path.replace(/^\.?\//, '');
    return new URL(path, base).href;
  }
  function normalize(m, base) {
    const grupos = [];
    const modelos = Array.isArray(m) ? m : (pick(m, 'modelos', 'models', 'cabanas', 'cabañas') || []);
    for (const mo of modelos) {
      const imgs = (pick(mo, 'imagenes', 'images', 'fotos', 'archivos') || []).map(x => typeof x === 'string' ? {src: x} : {src: pick(x, 'src', 'ruta', 'path', 'archivo', 'url'), thumb: pick(x, 'miniatura', 'thumb'), titulo: pick(x, 'titulo', 'nombre', 'alt')});
      if (imgs.length) grupos.push({nombre: pick(mo, 'nombre', 'name', 'titulo') || 'Modelo', imgs: imgs.filter(x => x.src).map(x => ({...x, src: resolve(x.src, base), thumb: x.thumb ? resolve(x.thumb, base) : null}))});
    }
    const bardas = Array.isArray(m) ? [] : (pick(m, 'bardas', 'cercados', 'bardas_y_cercados') || []);
    const bi = (Array.isArray(bardas) ? bardas : (bardas.imagenes || [])).map(x => typeof x === 'string' ? {src: x} : {src: pick(x, 'src', 'ruta', 'path', 'archivo', 'url'), thumb: pick(x, 'miniatura', 'thumb'), titulo: pick(x, 'nombre', 'titulo')});
    if (bi.length) grupos.push({nombre: 'Bardas y cercados', imgs: bi.filter(x => x.src).map(x => ({...x, src: resolve(x.src, base), thumb: x.thumb ? resolve(x.thumb, base) : null}))});
    return grupos;
  }
  async function loadGallery() {
    if (galStarted || !gal) return; galStarted = true;
    for (const url of ['./media/arquitectura/arquitectura.json', './datos/arquitectura.json', './arquitectura.json']) {
      try {
        const r = await fetch(url, {cache: 'no-cache'}); if (!r.ok) continue;
        galData = normalize(await r.json(), new URL(url, location.href).href);
        if (galData.length) break;
      } catch {}
    }
    if (!galData || !galData.length) { $('g-empty').hidden = false; return; }
    const tabs = $('g-tabs');
    galData.forEach((g, i) => {
      const b = el('button', {type: 'button', role: 'tab', 'aria-selected': String(i === 0)}); b.textContent = g.nombre;
      b.onclick = () => showGroup(i); tabs.append(b);
    });
    showGroup(0);
  }
  function showGroup(i) {
    [...$('g-tabs').children].forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
    const g = galData[i];
    $('g-name').textContent = g.nombre;
    const hero = $('g-hero');
    hero.src = g.imgs[0].src; hero.alt = g.nombre + ' · imagen principal';
    hero.onclick = () => openImages(g, 0);
    if (!calm) hero.animate([{opacity: 0, transform: 'scale(1.02)'}, {opacity: 1, transform: 'none'}], {duration: 500});
    const strip = $('g-strip'); strip.replaceChildren();
    g.imgs.forEach((im, j) => {
      const b = el('button', {type: 'button', 'aria-label': `${g.nombre}: imagen ${j + 1} de ${g.imgs.length}`});
      const t = el('img', {src: im.thumb || im.src, alt: '', loading: 'lazy', decoding: 'async'}); b.append(t);
      b.onclick = () => openImages(g, j); strip.append(b);
    });
  }
  function openImages(g, start) {
    let k = start;
    const wrap = el('div', {class: 'g-viewer'});
    const img = new Image();
    const bar = el('div', {class: 'reader-controls'});
    const prev = el('button', {type: 'button'}); prev.textContent = 'Anterior';
    const next = el('button', {type: 'button'}); next.textContent = 'Siguiente';
    const count = el('span', {'aria-live': 'polite'});
    const show = () => { img.src = g.imgs[k].src; img.alt = `${g.nombre}, imagen ${k + 1}`; count.textContent = `${k + 1} / ${g.imgs.length}`; };
    prev.onclick = () => { k = (k - 1 + g.imgs.length) % g.imgs.length; show(); };
    next.onclick = () => { k = (k + 1) % g.imgs.length; show(); };
    wrap.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') prev.click(); if (e.key === 'ArrowRight') next.click(); });
    bar.append(prev, count, next); wrap.append(bar, img); show();
    window.quintasOpenViewer?.(g.nombre, wrap);
  }

  // ---------- Visor incrustado (solo lectura)
  let visorStarted = false;
  function loadVisor() {
    if (visorStarted || !$('visor-frame')) return; visorStarted = true;
    $('visor-frame').src = '../index.html?modo=asesor';
  }

  // Carga diferida al entrar a cada capítulo
  const onShow = () => {
    if (section?.classList.contains('shown')) start();
    if (gal?.classList.contains('shown')) loadGallery();
    if ($('visor')?.classList.contains('shown')) loadVisor();
  };
  new MutationObserver(onShow).observe(document.getElementById('recorrido'), {subtree: true, attributes: true, attributeFilter: ['class']});
  onShow();
})();
