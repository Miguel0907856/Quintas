'use strict';
// Modo presentación: un solo lienzo ("mundo") y una cámara (translate + scale) que viaja entre pasos.
// Contenido y textos: los mismos de index.html; datos de ./datos/estudios.json y ./media/arquitectura/arquitectura.json.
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
  const VISOR = '../index.html?modo=asesor';
  const INTERACTIVE = 'a,button,input,label,select,textarea,.pz-ui-zone';
  let estudios = [], modelos = [], steps = [], cur = 0, overview = false, portrait = null, bounds = [0, 0, 1, 1], countRaf;

  // ---------- Climograma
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

  // ---------- Utilidades del lienzo
  const place = (n, x, y, w, h) => { Object.assign(n.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'}); return [x, y, w, h]; };
  const lazyImg = (parent, full, thumb, alt = '') => {
    const i = el('img', {alt, decoding: 'async'}, parent);
    i.dataset.full = full; if (thumb) i.dataset.thumb = thumb;
    i.onload = () => i.classList.add('ok');
    return i;
  };
  const load = (img, full = true) => {
    if (img.tagName === 'VIDEO') { if (!img.poster && img.dataset.poster) img.poster = img.dataset.poster; return; }
    const want = full ? img.dataset.full : (img.dataset.thumb || img.dataset.full);
    if (!want || img.dataset.cur === want || img.dataset.cur === img.dataset.full) return;
    if (want === img.dataset.full && img.dataset.srcset) { img.sizes = '100vw'; img.srcset = img.dataset.srcset; }
    img.dataset.cur = want; img.src = want;
  };
  // Fotos de paisaje (media/paisaje/paisaje.json): 2560 px en escritorio, 1200 px en celular vía srcset.
  const PAI = './media/paisaje/';
  let fotos = {};
  const srcsetOf = f => `${PAI + f.movil} 1200w, ${PAI + f.archivo} 2560w`;
  const photo = (parent, id, cls = 'bg') => {
    const f = fotos[id];
    const i = lazyImg(parent, f ? PAI + f.archivo : '', null, '');
    i.classList.add(cls); if (f) { i.dataset.srcset = srcsetOf(f); i.dataset.thumb = PAI + f.movil; }
    return i;
  };
  // Cambia la foto de un <img> ya creado (pestañas de Experiencias).
  const swapPhoto = (img, id) => {
    const f = fotos[id]; if (!f) return;
    img.dataset.full = PAI + f.archivo; img.dataset.srcset = srcsetOf(f);
    if (img.dataset.cur) { img.sizes = '100vw'; img.srcset = img.dataset.srcset; img.dataset.cur = img.dataset.full; img.src = img.dataset.full; }
  };
  const lazyVideo = (parent, src, poster, label) => {
    const v = el('video', {muted: '', loop: '', playsinline: '', preload: 'none', 'aria-label': label || ''}, parent);
    v.muted = true; v.dataset.src = src; v.dataset.poster = poster;
    return v;
  };

  // ---------- Visor de imágenes / video / brochure (fuera del lienzo)
  const box = el('div', {class: 'pz-box', hidden: '', role: 'dialog', 'aria-modal': 'true'}, document.body);
  const boxBar = el('div', {class: 'pz-box-bar'}, box);
  const boxTitle = el('strong', {}, boxBar);
  const boxClose = el('button', {type: 'button', text: 'Cerrar'}, boxBar);
  const boxBody = el('div', {class: 'pz-box-body'}, box);
  function openBox(title, node) {
    boxTitle.textContent = title; boxBody.replaceChildren(node); box.hidden = false;
    pauseAll(); boxClose.focus();
  }
  function closeBox() {
    boxBody.querySelectorAll('video').forEach(v => v.pause());
    boxBody.replaceChildren(); box.hidden = true; playCurrent();
  }
  boxClose.onclick = closeBox;
  box.addEventListener('click', e => { if (e.target === box) closeBox(); });
  const openImage = (src, title) => { const i = el('img', {src, alt: title}); openBox(title, i); };
  function openBrochure(page) {
    const wrap = el('div', {class: 'pz-reader'});
    const ctr = el('div', {class: 'pz-reader-ctr'}, wrap);
    const back = el('button', {type: 'button', text: 'Anterior'}, ctr);
    const count = el('span', {}, ctr);
    const fwd = el('button', {type: 'button', text: 'Siguiente'}, ctr);
    el('a', {href: './media/brochure-movil.pdf', download: 'Brochure-Quintas-de-Otinapa.pdf', text: 'Descargar PDF'}, ctr);
    const img = el('img', {}, wrap);
    const show = () => {
      img.src = './media/folleto-' + String(page).padStart(2, '0') + '.jpg';
      img.alt = 'Brochure de Quintas de Otinapa, página ' + page;
      count.textContent = page + ' / 14'; back.disabled = page === 1; fwd.disabled = page === 14;
    };
    back.onclick = () => { if (page > 1) { page--; show(); } };
    fwd.onclick = () => { if (page < 14) { page++; show(); } };
    show(); openBox('Brochure de Quintas de Otinapa', wrap);
  }
  function openFilm() {
    const v = el('video', {src: './media/quintas.mp4', controls: '', playsinline: '', poster: './media/sierra.jpg'});
    openBox('Tu vida en la montaña comienza aquí', v); v.play().catch(() => {});
  }
  const btn = (parent, text, cls, fn) => { const b = el('button', {type: 'button', class: cls || 'sec', text}, parent); b.onclick = fn; return b; };
  const link = (parent, text, href, cls) => el('a', {href, target: '_blank', rel: 'noopener', class: cls || 'pri', text}, parent);

  // ---------- Construcción
  function build() {
    portrait = innerWidth < innerHeight * .9;
    document.body.classList.toggle('portrait', portrait);
    world.replaceChildren(); steps = [];
    const CW = portrait ? 1000 : 1600, CH = portrait ? 1700 : 900, G = 140, TH = 360, GAP = 700;
    const all = [];
    const step = (node, b, extra = {}) => { node.dataset.step = steps.length; steps.push({node, box: b, imgs: [], thumbs: [], videos: [], ...extra}); return steps[steps.length - 1]; };
    // Marcos con foto de fondo: el contenido se encuadra completo ('fill') y la foto se extiende más allá del marco.
    const HERO = {full: true, fit: 'fill'};
    const COVER = HERO;
    // Fondo de foto para la vista de entrada a un marco grande (solo visible en ese paso).
    const frameBg = (b, id) => {
      const [x, y, w, h] = b, ex = w * 1.2, ey = h * .8;
      const bg = el('div', {class: 'pz pz-reveal pz-framebg'}, world);
      place(bg, x - ex, y - ey, w + 2 * ex, h + 2 * ey);
      const i = photo(bg, id); el('div', {class: 'veil'}, bg);
      return [bg, i];
    };
    let X = 0, Y = 0, rowH = 0;
    const slot = (w, h) => { const p = [X, Y]; X += w + GAP; rowH = Math.max(rowH, h); return p; };
    const newRow = () => { X = 0; Y += rowH + GAP * 1.6; rowH = 0; };
    const slide = (cls) => { const [x, y] = slot(CW, CH); const s = el('section', {class: 'pz pz-slide ' + cls}, world); const b = place(s, x, y, CW, CH); all.push(b); return [s, b]; };
    const copy = (s, kicker, title) => { const c = el('div', {class: 'pz-copy'}, s); el('p', {class: 'kick', text: kicker}, c); el('h2', {html: title}, c); return c; };

    // 1. Portada
    {
      const [s, b] = slide('pz-hero pz-full');
      // En vertical, foto vertical del sitio en lugar del video horizontal.
      const v = portrait ? photo(s, 'pino-hora-dorada-vertical') : lazyVideo(s, './media/sierra.mp4', './media/sierra.jpg', '');
      v.classList.add('bg');
      el('div', {class: 'veil'}, s);
      const c = copy(s, 'Otinapa · Durango', 'Tu vida en la montaña<br> <em>comienza aquí.</em>');
      const a = el('div', {class: 'acts'}, c); btn(a, 'Ver la película', 'sec', openFilm);
      step(s, b, {videos: portrait ? [] : [v], imgs: [v], ...COVER});
    }
    // 2. Paisaje
    {
      const [s, b] = slide('pz-hero pz-full');
      const v = lazyVideo(s, './media/lago.mp4', './media/lago.jpg', 'Escena de kayak del video promocional'); v.className = 'bg';
      el('div', {class: 'veil'}, s);
      el('p', {class: 'cap', text: 'Escena del video del proyecto'}, s);
      const c = copy(s, 'Sierra Madre Occidental', 'Entre pinos, encinos<br> y lagos.');
      el('p', {class: 'body', text: 'En las mesetas altas de Otinapa, el bosque se abre a prados de montaña. El proyecto contempla tres lagos, recorridos al aire libre y espacios para convivir.'}, c);
      el('div', {class: 'labels', html: '<span>Senderismo</span><span>Ciclismo de montaña</span><span>Fogatones</span></div>'}, c);
      el('div', {class: 'stats', html: '<div><strong>250 ha</strong><span>de bosque y prados, según el brochure</span></div><div><strong>≈1 hora</strong><span>desde el centro de Durango, según el brochure</span></div>'}, c);
      step(s, b, {videos: [v], imgs: [v], ...COVER});
    }
    // 2b. Secuencia "Paisaje": fotos del sitio a pantalla completa, Ken Burns lento y una palabra.
    const FOCO = {'caballos-al-atardecer': 'foco-abajo'};
    for (const [id, word] of [['niebla-sobre-la-sierra', 'Sierra'], ['lago-en-la-pradera', 'Lagos'], ['pradera-y-encino', 'Praderas'], ['caballos-al-atardecer', 'Vida']]) {
      if (!fotos[id]) continue;
      const [s, b] = slide('pz-hero pz-full pz-kb');
      const i = photo(s, id);
      // Punto focal propio cuando el tema de la foto no está al centro (el agua de lago-entre-arboles está abajo).
      if (FOCO[id]) i.classList.add(FOCO[id]);
      el('div', {class: 'veil soft'}, s);
      el('p', {class: 'word', text: word}, s);
      step(s, b, {imgs: [i], ...HERO});
    }
    // 3. Análisis territorial
    {
      const cols = portrait ? 2 : 3, rows = Math.ceil(estudios.length / cols);
      const tw = cols * CW + (cols - 1) * G, th = TH + rows * CH + (rows - 1) * G;
      const [FX, FY] = slot(tw, th);
      const tf = el('section', {class: 'pz pz-frame'}, world);
      const tb = place(tf, FX, FY, tw, th); all.push(tb);
      el('p', {text: 'Datos del predio'}, tf); el('h2', {text: 'Análisis territorial'}, tf);
      const fbox = [FX - G, FY - G, tw + 2 * G, th + 2 * G];
      const [tbg, tbi] = frameBg(fbox, 'vista-aerea-del-bosque');
      world.insertBefore(tbg, tf);
      const fstep = step(tf, fbox, {reveal: tbg});
      fstep.imgs.push(tbi);
      estudios.forEach((e, k) => {
        const c = k % cols, r = Math.floor(k / cols);
        const card = el('article', {class: 'pz pz-study'}, world);
        const b = place(card, FX + c * (CW + G), FY + TH + r * (CH + G), CW, CH);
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
        const st = step(card, b, {fig, cifra: e.cifra});
        if (e.imagen) { const i = lazyImg(m, './' + e.imagen, null, 'Mapa de ' + e.titulo.toLowerCase()); st.imgs.push(i); fstep.imgs.push(i); }
        if (e.climograma) { st.climo = climograma(e.climograma); m.append(st.climo); }
        if (e.slug === 'hidrologia') {
          const vb = el('div', {class: 'pz pz-reveal pz-iber'}, world);
          const vbox = place(vb, b[0], b[1], CW, CH);
          const v = lazyVideo(vb, './media/estudios/iber-tr50-v2.mp4', '', 'Simulación hidráulica Iber, tormenta de 50 años');
          el('p', {class: 'cap', text: 'Simulación hidráulica Iber · Tr50 años · tirante de agua'}, vb);
          step(vb, vbox, {videos: [v], full: true, reveal: vb});
        }
      });
    }
    newRow();
    // 4. Experiencias
    {
      const EXP = {
        senderos: ['Recorridos de montaña', 'El proyecto contempla un circuito de 8 km y rutas para correr y practicar ciclismo de montaña.', './media/senderos.jpg', 'Prados y bosque de Otinapa', 'Paisaje del brochure de Quintas de Otinapa'],
        lagos: ['Tres lagos en el desarrollo', 'La propuesta sitúa tres lagos dentro del plan maestro, entre el bosque y los espacios de descanso.', './media/lago.jpg', 'Reflejo del bosque sobre el agua', 'Escena del video del proyecto'],
        convivencia: ['Tiempo para convivir', 'La Casa Club, los fogatones y las áreas de descanso se conciben como puntos de reunión dentro del desarrollo.', './media/casa-club.jpg', 'Render de la Casa Club de Quintas de Otinapa', 'Visualización arquitectónica del proyecto'],
      };
      // Fondo: una foto del sitio por pestaña (Senderos alterna dos fotos), con fundido cruzado.
      const BG = {senderos: ['bosque-de-pinos', 'pastizal-dorado'], lagos: ['lago-y-encinos'], convivencia: ['caballos-al-atardecer']};
      const [s, b] = slide('pz-split pz-bgslide pz-xfade');
      const layers = [photo(s, BG.senderos[0]), photo(s, BG.senderos[0])];
      layers[0].classList.add('show');
      el('div', {class: 'veil'}, s);
      let front = 0, tab = 'senderos', turn = 0;
      const showBg = id => {
        const back = layers[1 - front];
        if (!layers[front].dataset.cur) { swapPhoto(layers[front], id); return; }
        swapPhoto(back, id); load(back, true);
        const flip = () => { back.classList.add('show'); layers[front].classList.remove('show'); front = 1 - front; };
        back.complete && back.naturalWidth ? flip() : back.addEventListener('load', flip, {once: true});
      };
      setInterval(() => {
        if (tab !== 'senderos' || steps[cur]?.node !== s || overview || calm) return;
        turn = 1 - turn; showBg(BG.senderos[turn]);
      }, 7000);
      const c = copy(s, 'Amenidades proyectadas', 'La sierra a tu ritmo.');
      const tabs = el('div', {class: 'tabs'}, c);
      const h = el('h3', {}, c), p = el('p', {class: 'body'}, c);
      const a = el('div', {class: 'acts'}, c); btn(a, 'Ver amenidades en el brochure', 'sec', () => openBrochure(9));
      const f = el('figure', {class: 'vis'}, s);
      const img = lazyImg(f, EXP.senderos[2], null, EXP.senderos[3]);
      const cap = el('figcaption', {}, f);
      const set = k => {
        const [n, t, src, alt, ca] = EXP[k];
        [...tabs.children].forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === k)));
        h.textContent = n; p.textContent = t; cap.textContent = ca; img.alt = alt;
        img.dataset.full = src; if (img.dataset.cur) { img.dataset.cur = src; img.src = src; }
        if (k !== tab) { tab = k; turn = 0; showBg(BG[k][0]); }
      };
      for (const [k, label] of [['senderos', 'Senderos'], ['lagos', 'Lagos'], ['convivencia', 'Convivencia']]) {
        const bt = btn(tabs, label, 'sec', () => set(k)); bt.dataset.k = k;
      }
      set('senderos');
      step(s, b, {imgs: [img, layers[0]], ...HERO});
    }
    // 5. Arquitectura
    {
      const [s, b] = slide('pz-hero pz-full');
      const img = lazyImg(s, './media/casa-club.jpg', null, 'Render actualizado de la Casa Club con techumbre inclinada y terraza entre pinos'); img.classList.add('bg');
      el('div', {class: 'veil'}, s);
      el('p', {class: 'cap', text: 'Render de la Casa Club · brochure actualizado'}, s);
      const c = copy(s, 'Arquitectura del proyecto', 'Casa Club');
      el('p', {class: 'body', text: 'Piedra, madera y cristal. Techumbres inclinadas y espacios de convivencia que miran al bosque.'}, c);
      el('p', {class: 'fine', text: 'La propuesta reúne terrazas, salón de usos múltiples y áreas de descanso. El acceso al desarrollo retoma los mismos materiales y proporciones.'}, c);
      const a = el('div', {class: 'acts'}, c);
      btn(a, 'Ver vistas del modelo', 'sec', () => openImage('./media/brochure-11.jpg', 'Casa Club · renders y vistas del modelo'));
      step(s, b, {imgs: [img], ...COVER});
    }
    // 5b. Acceso controlado (pegado a la Casa Club)
    {
      const ACC = ARQ + 'acceso/';
      const fotos = [
        ['acceso-caseta-y-pluma', 'Caseta de acceso con pluma vehicular, muros de piedra y pérgola de madera al atardecer'],
        ['acceso-glorieta', 'Caseta de acceso con jardinera central y pérgolas de madera'],
        ['acceso-entrada', 'Vehículo entrando al desarrollo por el acceso con plumas y muros de piedra']];
      fotos.forEach(([f, alt], k) => {
        const [s, b] = slide('pz-hero pz-full');
        const img = lazyImg(s, ACC + f + '.webp', ACC + f + '-t.webp', alt); img.classList.add('bg');
        el('div', {class: k ? 'veil soft' : 'veil'}, s);
        el('p', {class: 'cap', text: 'Render del acceso controlado · propuesta'}, s);
        if (!k) {
          const c = copy(s, 'Arquitectura del proyecto', 'Acceso controlado');
          el('p', {class: 'body', text: 'Una sola entrada al desarrollo, con caseta y plumas vehiculares.'}, c);
          el('p', {class: 'fine', text: 'Piedra, madera y techumbre inclinada, en el mismo lenguaje de la Casa Club.'}, c);
        }
        step(s, b, {imgs: [img], ...COVER, direct: k > 0});
      });
    }
    // 6. Modelos
    {
      const MW = CW, MH = portrait ? 1400 : 1000, IW = portrait ? 1000 : 1200, IH = Math.round(IW * .625);
      const SW = portrait ? 480 : 520, SH = Math.round(SW * .625);
      const TIPO = {exterior: 'Exterior', interior: 'Interior', planta: 'Planta', brochure: 'Brochure', barda: 'Barda'};
      // Mirador/Otinapa/Paraíso tiene 5 plantas: se usan las 3 de planta baja, una por cabaña.
      const PLANTAS = ['rustic-forest-cabin-floor-plan', 'cabana-otinapa-planta-baja-en-el-bosque', 'isometric-cabin-paradise-floorplan'];
      const prank = i => { const k = PLANTAS.findIndex(p => i.archivo.includes(p)); return k < 0 ? 99 : k; };
      const FIT = portrait ? 'fill' : 'full';
      const rowsH = TH + modelos.length * (MH + G);
      let mw = 0;
      const [MX, MY] = slot(1, rowsH); X -= 1 + GAP;
      const mf = el('section', {class: 'pz pz-frame'}, world);
      el('p', {text: 'Arquitectura'}, mf); el('h2', {text: 'Modelos de cabaña'}, mf);
      const fstep = step(mf, [0, 0, 1, 1]);
      modelos.forEach((mo, r) => {
        const y = MY + TH + r * (MH + G);
        const card = el('article', {class: 'pz pz-img pz-model'}, world);
        const b = place(card, MX, y, MW, MH);
        const port = mo.portada || mo.imagenes[0]?.archivo;
        const pinfo = mo.imagenes.find(i => i.archivo === port) || {};
        const ci = lazyImg(card, ARQ + port, pinfo.miniatura ? ARQ + pinfo.miniatura : null, mo.nombre);
        el('div', {class: 'name', html: `<small>${String(r + 1).padStart(2, '0')} · Modelo</small>`}, card).append(mo.nombre);
        card.classList.add('pz-full'); step(card, b, {imgs: [ci], full: true, fit: FIT, direct: true}); fstep.thumbs.push(ci);
        // Ruta: portada → todos los exteriores → todos los interiores → todas las plantas. Sin brochures.
        const others = mo.imagenes.filter(i => i.archivo !== port && i.tipo !== 'brochure');
        const by = t => others.filter(i => i.tipo === t);
        const route = mo.id === 'bardas' ? others
          : [...by('exterior'), ...by('interior'), ...by('planta').sort((a, b2) => prank(a) - prank(b2))];
        const rest = [...route, ...others.filter(i => !route.includes(i))];
        let x = MX + MW + G;
        rest.forEach((im, k) => {
          const isRoute = k < route.length;
          const w = isRoute ? IW : SW, h = isRoute ? IH : SH;
          const d = el('div', {class: 'pz pz-img' + (isRoute ? '' : ' pz-extra')}, world);
          const bx = place(d, x, y + (isRoute ? (MH - IH) / 2 : (MH - SH) / 2), w, h);
          const ii = lazyImg(d, ARQ + im.archivo, im.miniatura ? ARQ + im.miniatura : null, `${mo.nombre} · ${TIPO[im.tipo] || ''}`);
          if (isRoute) {
            d.classList.add('pz-full');
            if (im.tipo === 'planta' || im.tipo === 'brochure') d.classList.add('pz-contain');
            el('p', {class: 'pz-tag', text: `${mo.nombre} · ${TIPO[im.tipo] || 'Imagen'}`}, d);
            step(d, bx, {imgs: [ii], full: true, fit: d.classList.contains('pz-contain') ? 'fill' : FIT, direct: true});
            fstep.thumbs.push(ii);
          }
          else {
            d.classList.add('pz-ui-zone'); d.dataset.zoom = ARQ + im.archivo; d.dataset.title = mo.nombre;
            fstep.thumbs.push(ii);
          }
          x += w + G / 2;
        });
        mw = Math.max(mw, x - MX);
      });
      place(mf, MX, MY, mw, rowsH); all.push([MX, MY, mw, rowsH]);
      X = MX + mw + GAP; rowH = Math.max(rowH, rowsH);
      fstep.box = [MX - G, MY - G, Math.min(mw, portrait ? MW * 1.6 : MW * 3) + 2 * G, rowsH + 2 * G];
      const [mbg, mbi] = frameBg(fstep.box, 'encinos-verdes');
      world.insertBefore(mbg, mf);
      fstep.reveal = mbg; fstep.imgs.push(mbi);
    }
    newRow();
    // 7. Plan maestro
    {
      const [s, b] = slide('pz-split pz-bgslide pz-dim');
      const pbg = photo(s, 'pinos-al-atardecer');
      el('div', {class: 'veil'}, s);
      const c = copy(s, 'Plan maestro · 3 de diciembre de 2026', 'El proyecto sobre<br> el territorio.');
      el('p', {class: 'body', text: 'Mueve el control para alternar entre el plano y la vista con ortofoto. Ambas láminas muestran la distribución del desarrollo.'}, c);
      const a = el('div', {class: 'acts'}, c);
      btn(a, 'Ampliar plano', 'sec', () => openImage('./media/plano.jpg', 'Plano de lotificación · 03-12-2026'));
      btn(a, 'Ampliar ortofoto', 'sec', () => openImage('./media/ortofoto.jpg', 'Plano con ortofoto · 03-12-2026'));
      link(el('div', {class: 'acts'}, c), 'Abrir visor interactivo', VISOR);
      const f = el('div', {class: 'vis cmp'}, s);
      const wrap = el('div', {class: 'cmp-box', style: '--show:50%'}, f);
      const i1 = lazyImg(wrap, './media/plano.jpg', null, 'Plano de lotificación del desarrollo');
      const i2 = lazyImg(wrap, './media/ortofoto.jpg', null, 'Misma área del desarrollo sobre una ortofoto'); i2.classList.add('over');
      el('span', {class: 'div', 'aria-hidden': 'true'}, wrap);
      el('label', {html: '<span>Ortofoto</span><span>Plano</span>'}, f);
      const r = el('input', {type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Proporción visible de la ortofoto'}, f);
      r.oninput = () => wrap.style.setProperty('--show', r.value + '%');
      step(s, b, {imgs: [i1, i2, pbg], ...HERO});
    }
    // 8. Visor
    {
      const [s, b] = slide('pz-visor');
      el('p', {class: 'kick', text: 'Disponibilidad en vivo'}, s);
      el('h3', {text: 'Visor de lotes'}, s);
      link(s, 'Abrir visor de lotes', VISOR);
      step(s, b);
    }
    // 9. Lotes
    {
      const [s, b] = slide('pz-lots pz-bgslide');
      const lbg = photo(s, 'pradera-con-nubes');
      el('div', {class: 'veil'}, s);
      const c = copy(s, 'Tipologías del brochure', 'Cuatro formas de vivir<br> la montaña.');
      el('div', {class: 'cards', html: '<div><span>Campestre</span><strong>1,000 m²</strong></div><div><span>Villa</span><strong>2,000 m²</strong></div><div><span>Estancia</span><strong>5,000 m²</strong></div><div><span>Hacienda</span><strong>10,000 m²</strong></div>'}, c);
      el('p', {class: 'fine', text: 'Superficies según el brochure. Consulta la disponibilidad y condiciones vigentes.'}, c);
      const a = el('div', {class: 'acts'}, c);
      link(a, 'Explorar lotes en el mapa', VISOR);
      btn(a, 'Ver fichas del brochure', 'sec', () => openBrochure(13));
      step(s, b, {imgs: [lbg], ...HERO});
    }
    // 10. Visita
    {
      const [s, b] = slide('pz-hero pz-closing pz-full');
      // Foto del sitio: horizontal en escritorio y vertical en celular.
      const bg = photo(s, portrait ? 'lago-vertical' : 'lago-reflejo-atardecer');
      el('div', {class: 'veil'}, s);
      const c = copy(s, 'Quintas de Otinapa', 'Ven a conocer<br> el lugar.');
      const a = el('div', {class: 'acts'}, c);
      link(a, 'Explorar el visor de lotes', VISOR);
      btn(a, 'Leer brochure', 'sec', () => openBrochure(1));
      const k = el('div', {class: 'contact'}, c);
      el('span', {text: 'Ventas'}, k); el('strong', {text: '618 460 71 81'}, k); el('span', {text: 'ventas@quintadeotinapa.com'}, k);
      const status = el('span', {role: 'status', class: 'status'});
      btn(k, 'Copiar datos de contacto', 'sec', async () => {
        try { await navigator.clipboard.writeText('Quintas de Otinapa · Ventas\n618 460 71 81\nventas@quintadeotinapa.com'); status.textContent = 'Datos copiados.'; }
        catch { status.textContent = 'Selecciona los datos para copiarlos.'; }
      });
      k.append(status);
      step(s, b, {imgs: [bg], ...COVER});
    }

    const x0 = Math.min(...all.map(b => b[0])), y0 = Math.min(...all.map(b => b[1]));
    const x1 = Math.max(...all.map(b => b[0] + b[2])), y1 = Math.max(...all.map(b => b[1] + b[3]));
    bounds = [x0 - 300, y0 - 300, x1 - x0 + 600, y1 - y0 + 600];
    Object.assign(world.style, {width: x1 + 'px', height: y1 + 'px'});
  }

  // ---------- Cámara y videos
  function camera([x, y, w, h], pad = .9, instant = false) {
    const vw = innerWidth, vh = innerHeight, s = pad === 'full' ? Math.max(vw / w, vh / h) : pad === 'fill' ? Math.min(vw / w, vh / h) : Math.min(vw * pad / w, vh * pad / h);
    const tx = vw / 2 - (x + w / 2) * s, ty = vh / 2 - (y + h / 2) * s;
    document.body.classList.toggle('pz-instant', instant || calm);
    world.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${s.toFixed(5)})`;
  }
  function pauseAll() { world.querySelectorAll('video').forEach(v => v.pause()); }
  function playCurrent() {
    pauseAll();
    if (overview || !box.hidden || document.hidden) return;
    for (const v of steps[cur]?.videos || []) {
      if (!v.src) v.src = v.dataset.src;
      if (!calm) v.play().catch(() => {});
    }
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
    const prevStep = overview ? null : steps[cur];
    cur = Math.max(0, Math.min(steps.length - 1, i));
    overview = false;
    const s = steps[cur];
    s.imgs.forEach(im => load(im, true)); s.thumbs.forEach(im => load(im, false));
    const n = steps[cur + 1]; if (n) n.imgs.forEach(im => load(im, true));
    // Entre imágenes de los modelos: cambio directo (sin viaje de cámara), con un fundido breve.
    const cut = !instant && !calm && prevStep && prevStep !== s && prevStep.direct && s.direct;
    camera(s.box, s.full ? (s.fit || 'full') : .9, instant || cut);
    bleed(s);
    if (cut) world.animate([{opacity: .15}, {opacity: 1}], {duration: 380, easing: 'ease-out'});
    world.querySelectorAll('.pz-active').forEach(x => x.classList.remove('pz-active'));
    s.node?.classList.add('pz-active');
    world.querySelectorAll('.pz-reveal.on').forEach(x => x.classList.remove('on'));
    s.reveal?.classList.add('on');
    if (s.fig) countUp(s.fig, s.cifra);
    if (s.climo) { s.climo.classList.remove('drawn'); setTimeout(() => s.climo.classList.add('drawn'), calm ? 0 : 700); }
    playCurrent();
    $('pz-count').textContent = (cur + 1) + ' / ' + steps.length;
    $('pz-fill').style.width = ((cur + 1) / steps.length * 100) + '%';
    history.replaceState(null, '', '#paso-' + (cur + 1));
  }
  // La foto de fondo cubre exactamente la pantalla: se extiende fuera del marco solo lo necesario.
  function bleed(s) {
    world.querySelectorAll('.pz-bleed').forEach(n => { n.classList.remove('pz-bleed'); n.style.removeProperty('--bx'); n.style.removeProperty('--by'); });
    if (!s || !s.full || !s.node) return;
    const [, , w, h] = s.box, sc = Math.min(innerWidth / w, innerHeight / h);
    s.node.classList.add('pz-bleed');
    s.node.style.setProperty('--bx', Math.max(0, (innerWidth / sc - w) / 2 + 2).toFixed(1) + 'px');
    s.node.style.setProperty('--by', Math.max(0, (innerHeight / sc - h) / 2 + 2).toFixed(1) + 'px');
  }
  function showOverview() {
    overview = true; pauseAll(); bleed(null);
    world.querySelectorAll('.pz-reveal.on').forEach(x => x.classList.remove('on'));
    world.querySelectorAll('.pz-active').forEach(x => x.classList.remove('pz-active'));
    steps.forEach(st => { st.imgs.forEach(im => load(im, false)); st.thumbs.forEach(im => load(im, false)); });
    camera(bounds, .96);
  }
  const hint = () => $('pz-hint').classList.add('off');
  const next = () => { hint(); overview ? go(cur) : go(cur + 1); };
  const prev = () => { hint(); overview ? go(cur) : go(cur - 1); };

  // ---------- Controles
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!box.hidden) { if (e.key === 'Escape') closeBox(); return; }
    if (e.target.closest?.('input,select,textarea')) return;
    if (['ArrowRight', ' ', 'PageDown'].includes(e.key) && !e.target.closest?.('a,button')) { next(); e.preventDefault(); }
    else if (e.key === 'Enter' && !e.target.closest?.('a,button')) { next(); e.preventDefault(); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { prev(); e.preventDefault(); }
    else if (e.key === 'Escape' || e.key === 'o' || e.key === 'O') { overview ? go(cur) : showOverview(); hint(); }
    else if (e.key === 'Home') go(0); else if (e.key === 'End') go(steps.length - 1);
  });
  let swiped = false;
  view.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (overview) { const t = e.target.closest('[data-step]'); go(t ? +t.dataset.step : cur); hint(); return; }
    const z = e.target.closest('[data-zoom]');
    if (z) { openImage(z.dataset.zoom, z.dataset.title); return; }
    if (e.target.closest(INTERACTIVE)) return;
    next();
  });
  $('pz-ov').onclick = () => { overview ? go(cur) : showOverview(); hint(); };
  let t0 = null;
  view.addEventListener('touchstart', e => { t0 = e.touches.length === 1 && !e.target.closest('input') ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null; }, {passive: true});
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
  document.addEventListener('visibilitychange', playCurrent);
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
    const p = innerWidth < innerHeight * .9;
    if (p !== portrait) build();
    overview ? camera(bounds, .96, true) : go(cur, true);
  }, 150); });

  // ---------- Inicio
  Promise.all([
    fetch('./datos/estudios.json', {cache: 'no-cache'}).then(r => r.json()).catch(() => ({estudios: []})),
    fetch(ARQ + 'arquitectura.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : {modelos: []}).catch(() => ({modelos: []})),
    fetch(PAI + 'paisaje.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : {fotos: []}).catch(() => ({fotos: []})),
  ]).then(([d, a, p]) => {
    fotos = Object.fromEntries((p.fotos || []).map(f => [f.id, f]));
    estudios = d.estudios || [];
    modelos = (a.modelos || []).filter(m => m.imagenes && m.imagenes.length);
    build();
    const h = /#paso-(\d+)/.exec(location.hash);
    go(h ? +h[1] - 1 : 0, true);
  });
})();
