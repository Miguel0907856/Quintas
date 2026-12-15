'use strict';
const $ = id => document.getElementById(id);
const slides = [...document.querySelectorAll('.slide')];
const nav = [...document.querySelectorAll('nav a')];
const dialog = $('viewer');
const ambient = $('ambient');
$('share-presentation').onclick = async () => {
  const url = new URL('./', location.href).href;
  const feedback = $('share-feedback');
  try {
    if (navigator.share) await navigator.share({title:'Quintas de Otinapa', url});
    else {
      await navigator.clipboard.writeText(url);
      feedback.textContent = 'Enlace copiado.';
      feedback.hidden = false;
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      feedback.textContent = url;
      feedback.hidden = false;
    }
  }
};
let index = 0;
const paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let restoreFocus;
ambient.volume = .28;
$('progress').max = slides.length;

const experiences = {
  senderos: ['Recorridos de montaña', 'El proyecto contempla un circuito de 8 km y rutas para correr y practicar ciclismo de montaña.', './media/senderos.jpg', 'Prados y bosque de Otinapa', 'Paisaje del brochure de Quintas de Otinapa'],
  lagos: ['Tres lagos en el desarrollo', 'La propuesta sitúa tres lagos dentro del plan maestro, entre el bosque y los espacios de descanso.', './media/lago.jpg', 'Reflejo del bosque sobre el agua', 'Escena del video del proyecto'],
  convivencia: ['Tiempo para convivir', 'La Casa Club, los fogatones y las áreas de descanso se conciben como puntos de reunión dentro del desarrollo.', './media/casa-club.jpg', 'Render de la Casa Club de Quintas de Otinapa', 'Visualización arquitectónica del proyecto'],
};
const experienceButtons = [...document.querySelectorAll('[data-experience]')];
for (const button of experienceButtons) {
  button.onclick = () => {
    const [name, text, src, alt, caption] = experiences[button.dataset.experience];
    experienceButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    $('experience-name').textContent = name;
    $('experience-text').textContent = text;
    $('experience-caption').textContent = caption;
    const image = $('experience-photo');
    image.src = src;
    image.alt = alt;
    if (!paused) image.animate?.([{opacity:.45, transform:'scale(1.035)'},{opacity:1, transform:'scale(1)'}], {duration:440});
  };
}

function updateMotion() {
  document.body.classList.toggle('motion-paused', paused);
  slides.forEach((slide, i) => slide.querySelectorAll('.motion-video').forEach(video => {
    if (i === index && !paused && !dialog.open && !document.hidden) video.play().catch(() => {});
    else video.pause();
  }));
}

function show(i, fromNavigation = false) {
  index = Math.max(0, Math.min(i, slides.length - 1));
  slides.forEach((slide, j) => {
    slide.classList.toggle('shown', j === index);
    slide.setAttribute('aria-hidden', String(j !== index));
  });
  nav.forEach((link, j) => {
    if (j === index) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  });
  const currentLink = nav[index];
  const scroller = currentLink.parentElement;
  const currentRect = currentLink.getBoundingClientRect();
  const scrollRect = scroller.getBoundingClientRect();
  if (currentRect.left < scrollRect.left || currentRect.right > scrollRect.right) {
    scroller.scrollLeft += currentRect.left - scrollRect.left - (scroller.clientWidth - currentRect.width) / 2;
  }
  $('prev').disabled = index === 0;
  $('next').disabled = index === slides.length - 1;
  $('progress').value = index + 1;
  $('position').textContent = (index + 1) + ' de ' + slides.length;
  if (fromNavigation) window.scrollTo(0, 0);
  updateMotion();
}

function fromHash() {
  const found = slides.findIndex(slide => '#' + slide.id === location.hash);
  show(found < 0 ? 0 : found, true);
}
function move(step) {
  const next = index + step;
  if (next >= 0 && next < slides.length) location.hash = '#' + slides[next].id;
}
window.addEventListener('hashchange', fromHash);
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
document.addEventListener('keydown', event => {
  if (dialog.open || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  if (event.key === 'ArrowRight') move(1);
  if (event.key === 'ArrowLeft') move(-1);
});
function updateAmbience() {
  if (!dialog.open && !document.hidden) {
    ambient.play().catch(error => {
      if (error.name === 'NotAllowedError') {
        document.addEventListener('click', updateAmbience, {once: true});
        document.addEventListener('keydown', updateAmbience, {once: true});
      }
    });
  } else ambient.pause();
}
document.addEventListener('visibilitychange', () => { updateMotion(); updateAmbience(); });

function openViewer(title, element) {
  restoreFocus = document.activeElement;
  $('viewer-title').textContent = title;
  $('viewer-content').replaceChildren(element);
  dialog.showModal();
  updateAmbience();
  updateMotion();
  $('close').focus();
}
for (const button of document.querySelectorAll('[data-map]')) {
  button.onclick = () => {
    const frame = document.createElement('iframe');
    frame.title = 'Visor de lotes de Quintas de Otinapa';
    frame.src = '../';
    frame.allow = 'geolocation';
    frame.className = 'map-frame';
    openViewer('Visor interactivo de Quintas de Otinapa', frame);
  };
}

function browseBrochure(initial) {
  let page = initial;
  const reader = document.createElement('div');
  reader.className = 'brochure-reader';
  const image = new Image();
  const controls = document.createElement('div');
  controls.className = 'reader-controls';
  const back = document.createElement('button');
  const forward = document.createElement('button');
  const count = document.createElement('span');
  const download = document.createElement('a');
  back.type = forward.type = 'button';
  back.textContent = 'Anterior';
  forward.textContent = 'Siguiente';
  count.setAttribute('aria-live', 'polite');
  download.href = './media/brochure-movil.pdf';
  download.download = 'Brochure-Quintas-de-Otinapa.pdf';
  download.textContent = 'Descargar PDF';
  function showPage() {
    image.src = './media/folleto-' + String(page).padStart(2, '0') + '.jpg';
    image.alt = 'Brochure de Quintas de Otinapa, página ' + page;
    count.textContent = page + ' / 14';
    back.disabled = page === 1;
    forward.disabled = page === 14;
  }
  back.onclick = () => { if (page > 1) { page--; showPage(); } };
  forward.onclick = () => { if (page < 14) { page++; showPage(); } };
  reader.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') back.click();
    if (event.key === 'ArrowRight') forward.click();
  });
  controls.append(back, count, forward, download);
  reader.append(controls, image);
  showPage();
  openViewer('Brochure de Quintas de Otinapa', reader);
}
for (const button of document.querySelectorAll('[data-brochure]')) {
  button.onclick = () => browseBrochure(Number(button.dataset.brochure));
}
$('copy-contact').onclick = async () => {
  try {
    await navigator.clipboard.writeText('Quintas de Otinapa · Ventas\n618 460 71 81\nventas@quintadeotinapa.com');
    $('copy-status').textContent = 'Datos copiados.';
  } catch {
    $('copy-status').textContent = 'Selecciona los datos para copiarlos.';
  }
};
for (const button of document.querySelectorAll('[data-image]')) {
  button.onclick = () => {
    const image = new Image();
    image.src = button.dataset.image;
    image.alt = button.dataset.title;
    openViewer(button.dataset.title, image);
  };
}
$('film').onclick = () => {
  const film = document.createElement('video');
  film.src = './media/quintas.mp4';
  film.controls = true;
  film.playsInline = true;
  film.poster = './media/sierra.jpg';
  openViewer('Tu vida en la montaña comienza aquí', film);
  film.play().catch(() => {});
};
$('close').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  $('viewer-content').querySelector('video')?.pause();
  $('viewer-content').replaceChildren();
  updateAmbience();
  updateMotion();
  restoreFocus?.focus();
});
$('reveal').oninput = event => $('comparison').style.setProperty('--show', event.target.value + '%');
fromHash();
updateAmbience();
