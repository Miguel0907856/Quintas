'use strict';
const $ = id => document.getElementById(id);
const slides = [...document.querySelectorAll('.slide')];
const nav = [...document.querySelectorAll('nav a')];
const dialog = $('viewer');
const ambient = $('ambient');
let index = 0;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let ambience = false;
let restoreFocus;
ambient.volume = .28;

function updateMotion() {
  document.body.classList.toggle('motion-paused', paused);
  $('motion').textContent = paused ? 'Reanudar animación' : 'Pausar animación';
  $('motion').setAttribute('aria-pressed', String(paused));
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
$('motion').onclick = () => { paused = !paused; updateMotion(); };

function updateAmbience() {
  if (ambience && !dialog.open && !document.hidden) {
    ambient.play().catch(() => {
      ambience = false;
      updateAmbience();
    });
  } else ambient.pause();
  $('ambient-toggle').textContent = ambience ? 'Silenciar ambiente' : 'Activar ambiente';
  $('ambient-toggle').setAttribute('aria-pressed', String(ambience));
}
$('ambient-toggle').onclick = () => { ambience = !ambience; updateAmbience(); };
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
