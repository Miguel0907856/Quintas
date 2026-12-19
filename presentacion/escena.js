'use strict';
// Navegación tipo Prezi: vista general (tecla O), rueda/trackpad con antirrebote, deslizar en celular, barra superior.
(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const dialog = document.getElementById('viewer');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const current = () => Math.max(0, slides.findIndex(s => s.classList.contains('shown')));
  const go = step => window.quintasMove?.(step);
  const busy = () => dialog?.open || document.body.classList.contains('overview');
  // Zonas con gestos propios: no cambian de diapositiva.
  const own = t => t?.closest?.('#t-stage,.g-strip,.terr-tabs,.g-tabs,.visor-frame,iframe,input,textarea,select,.ndvi-cmp,.comparison,nav');

  // El salto del ancla (#capitulo) no debe esconder la cabecera.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('load', () => setTimeout(() => scrollTo(0, 0), 80));
  addEventListener('hashchange', () => { scrollTo(0, 0); setTimeout(() => scrollTo(0, 0), 80); });

  // Barra de progreso fina arriba
  const bar = document.createElement('div');
  bar.className = 'scene-bar'; bar.setAttribute('aria-hidden', 'true');
  document.body.prepend(bar);

  // ---------- Vista general ----------
  const ov = document.createElement('div');
  ov.className = 'overview-grid'; ov.id = 'overview'; ov.hidden = true;
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Vista general de capítulos');
  const names = [...document.querySelectorAll('nav a')].map(a => a.textContent.trim());
  slides.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ov-card';
    const img = s.querySelector('img[src]:not([src$=".png"]), video[poster]');
    const src = s.dataset.ov || (img ? (img.poster || img.getAttribute('src')) : '');
    if (src) b.style.backgroundImage = `linear-gradient(0deg,#0b1510ee,#0b151040),url("${src}")`;
    const h = s.querySelector('h1,h2');
    b.innerHTML = `<span class="ov-n">${String(i + 1).padStart(2, '0')}</span><strong></strong><small></small>`;
    b.querySelector('strong').textContent = names[i] || '';
    b.querySelector('small').textContent = h ? h.textContent.trim().replace(/\s+/g, ' ') : '';
    b.onclick = () => openSlide(i, b);
    ov.append(b);
  });
  document.body.append(ov);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ov-toggle'; btn.title = 'Vista general (O)';
  btn.setAttribute('aria-label', 'Vista general de capítulos');
  btn.innerHTML = '<span></span><span></span><span></span><span></span>';
  btn.onclick = () => toggle();
  document.querySelector('.controls .progress')?.append(btn);

  function toggle(force) {
    const on = force ?? ov.hidden;
    if (on) {
      [...ov.children].forEach((c, i) => c.classList.toggle('now', i === current()));
      ov.hidden = false; document.body.classList.add('overview');
      requestAnimationFrame(() => ov.classList.add('in'));
      ov.children[current()]?.focus();
    } else {
      ov.classList.remove('in'); document.body.classList.remove('overview');
      setTimeout(() => { ov.hidden = true; }, calm ? 0 : 380);
    }
  }
  function openSlide(i, card) {
    if (calm) { toggle(false); window.quintasShow?.(i); return; }
    const r = card.getBoundingClientRect();
    const sx = innerWidth / r.width, sy = innerHeight / r.height;
    const dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
    ov.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    ov.animate([{transform: 'none', opacity: 1}, {transform: `translate(${dx}px,${dy}px) scale(${Math.min(sx, sy)})`, opacity: 0}], {duration: 620, easing: 'cubic-bezier(.6,0,.3,1)'});
    setTimeout(() => { window.quintasShow?.(i); ov.classList.remove('in'); ov.hidden = true; document.body.classList.remove('overview'); }, 520);
  }
  ov.addEventListener('keydown', e => {
    const cards = [...ov.children]; const k = cards.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { cards[Math.min(cards.length - 1, k + 1)]?.focus(); e.preventDefault(); e.stopPropagation(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { cards[Math.max(0, k - 1)]?.focus(); e.preventDefault(); e.stopPropagation(); }
  });
  document.addEventListener('keydown', e => {
    if (dialog?.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'o' || e.key === 'O') { toggle(); e.preventDefault(); return; }
    if (e.key === 'Escape' && !ov.hidden) { toggle(false); return; }
    if (busy()) return;
    if (e.key === 'PageDown') { go(1); e.preventDefault(); }
    if (e.key === 'PageUp') { go(-1); e.preventDefault(); }
  }, true);

  // ---------- Rueda / trackpad: una diapositiva por gesto ----------
  let lock = 0, acc = 0, accT = 0;
  addEventListener('wheel', e => {
    if (busy() || own(e.target) || e.ctrlKey) return;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    // si la diapositiva tiene contenido que desplazar en esa dirección, deja desplazar
    const root = document.scrollingElement;
    if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      if (d > 0 && root.scrollTop + innerHeight < root.scrollHeight - 2) return;
      if (d < 0 && root.scrollTop > 2) return;
    }
    e.preventDefault();
    const now = performance.now();
    if (now < lock) return;
    if (now - accT > 220) acc = 0;
    acc += d; accT = now;
    if (Math.abs(acc) > 45) { go(acc > 0 ? 1 : -1); acc = 0; lock = now + 950; }
  }, {passive: false});

  // ---------- Deslizar en celular ----------
  let t0 = null;
  addEventListener('touchstart', e => { t0 = busy() || own(e.target) || e.touches.length > 1 ? null : {x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now()}; }, {passive: true});
  addEventListener('touchend', e => {
    if (!t0) return; const p = e.changedTouches[0];
    const dx = p.clientX - t0.x, dy = p.clientY - t0.y, dt = Date.now() - t0.t; t0 = null;
    if (dt < 700 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) go(dx < 0 ? 1 : -1);
  }, {passive: true});

  // ---------- Cifras que cuentan (fuera del capítulo territorial) ----------
  function count(el) {
    const txt = el.dataset.count; const m = txt.match(/^([^\d]*)([\d.,]+)(.*)$/);
    if (!m || calm) { el.textContent = txt; return; }
    const target = parseFloat(m[2].replace(/,/g, '')); const dec = (m[2].split('.')[1] || '').length;
    const t0 = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - t0) / 1100); const v = target * (1 - Math.pow(1 - k, 3));
      el.textContent = m[1] + v.toLocaleString('es-MX', {minimumFractionDigits: dec, maximumFractionDigits: dec}) + m[3];
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  addEventListener('quintas:slide', e => slides[e.detail]?.querySelectorAll('[data-count]').forEach(count));
  slides[current()]?.querySelectorAll('[data-count]').forEach(count);
})();
