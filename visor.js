'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map');
const context = canvas.getContext('2d');
const features = window.proyecto?.features || [];
const {roads = [], places = []} = window.mapaBase || {};
const lots = features.filter(f => f.properties.capa === 'lote');
const uses = features.filter(f => f.properties.capa === 'uso');
// Solo tres estatus. "Sin verificar" (nunca marcado) se trata como Disponible.
const colors = {'Disponible': '#9fbfc5', 'Apartado': '#f2b134', 'Vendido': '#ea776f'};
const saleStates = {sold: 'Vendido', reserved: 'Apartado', unsold: 'Disponible'};
const stateOf = {'Vendido': 'sold', 'Apartado': 'reserved', 'Disponible': 'unsold'};
// ?modo=asesor: visor de solo lectura (oculta "Cambiar estado"; el PIN sigue siendo obligatorio en el visor normal).
const modoAsesor = new URLSearchParams(location.search).get('modo') === 'asesor';
const salesEndpoint = window.quintasSalesEndpoint;
const puedeEditar = !modoAsesor && !!salesEndpoint;
const salesCacheKey = 'quintas-estados-compartidos-v1';
let sales = {};
try { sales = JSON.parse(localStorage.getItem(salesCacheKey)) || {}; } catch {}
const currentStatus = feature => saleStates[sales[feature.properties.id]]
  || (feature.properties.estado === 'Vendido' ? 'Vendido' : 'Disponible');
const useColors = {'Áreas verdes': '#61b171', 'Negocios hospitalarios': '#b27bc1',
  'Amenidades': '#dfaa53', 'Cuerpos de agua': '#64b5d9', 'Reservas': '#b4a277'};
const ratio = Math.cos(24.1 * Math.PI / 180);
const region = [-105.09, 23.97, -104.57, 24.21];
const view = {x: -104.8, y: 24.1, scale: 1000};
let width, height, dpi, shown = lots, selected, gps, accuracy, frame;
let lastAnnounced, gpsError = '';
const number = new Intl.NumberFormat('es-MX', {maximumFractionDigits: 2});
const polygons = feature => feature.geometry.type === 'Polygon'
  ? [feature.geometry.coordinates] : feature.geometry.coordinates;
function bounds(items) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const feature of items) for (const poly of polygons(feature)) for (const [x, y] of poly[0]) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
  return Number.isFinite(box[0]) ? box : region;
}
const lotBounds = new Map([...lots, ...uses].map(f => [f, bounds([f])]));
const project = bounds([...lots, ...uses]);
function xy([lon, lat]) {
  return [(lon - view.x) * view.scale * ratio + width / 2, (view.y - lat) * view.scale + height / 2];
}
function unproject(x, y) {
  return [view.x + (x - width / 2) / view.scale / ratio, view.y - (y - height / 2) / view.scale];
}
function fit([west, south, east, north]) {
  view.x = (west + east) / 2;
  view.y = (south + north) / 2;
  view.scale = Math.min(450000, width * .84 / ((east - west) * ratio), height * .84 / (north - south));
  schedule();
}
function rescale(factor, x = width / 2, y = height / 2) {
  const [a, b] = unproject(x, y);
  view.scale = Math.min(450000, Math.max(450, view.scale * factor));
  const [c, d] = unproject(x, y);
  view.x += a - c; view.y += b - d;
  schedule();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(() => { frame = null; draw(); });
}
function path(coords) {
  if (!coords.length) return;
  context.moveTo(...xy(coords[0]));
  for (let i = 1; i < coords.length; i++) context.lineTo(...xy(coords[i]));
}
const roadStyle = {
  motorway: ['#f4c36e', 3], trunk: ['#efbd71', 3], primary: ['#eee0a6', 2.6],
  secondary: ['#dad5ad', 2.2], tertiary: ['#cecdb1', 1.6],
  unclassified: ['#c5cabb', 1.05], residential: ['#cdd1c5', .9], living_street: ['#cdd1c5', .9],
};
const roadGroups = new Map();
for (const [type, name, coords] of roads) {
  const key = type.replace('_link', '');
  if (!roadGroups.has(key)) roadGroups.set(key, []);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of coords) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
  roadGroups.get(key).push({coords, box, name});
}
function paintPolygon(feature, fill, stroke, lineWidth) {
  context.beginPath();
  for (const poly of polygons(feature)) for (const ring of poly) {
    path(ring); context.closePath();
  }
  context.fillStyle = fill; context.fill('evenodd');
  context.strokeStyle = stroke; context.lineWidth = lineWidth; context.stroke();
}
function dot(point, color, radius) {
  const [x, y] = xy(point);
  if (x < 0 || y < 0 || x > width || y > height) return;
  context.beginPath(); context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fillStyle = color; context.fill();
}
function draw() {
  context.setTransform(dpi, 0, 0, dpi, 0, 0);
  context.fillStyle = '#e7ece0'; context.fillRect(0, 0, width, height);
  context.lineJoin = context.lineCap = 'round';
  const [west, south] = unproject(0, height);
  const [east, north] = unproject(width, 0);
  const labels = [];
  for (const kind of Object.keys(roadStyle).reverse()) {
    const [color, weight] = roadStyle[kind];
    context.beginPath();
    for (const {coords, box, name} of roadGroups.get(kind) || []) {
      if (box[2] < west || box[0] > east || box[3] < south || box[1] > north) continue;
      path(coords);
      if (name && view.scale > 18000 && !['residential', 'living_street'].includes(kind)) {
        labels.push([name, ...xy(coords[Math.floor(coords.length / 2)])]);
      }
    }
    context.strokeStyle = color; context.lineWidth = weight; context.stroke();
  }
  context.font = '11px system-ui';
  const occupied = new Set();
  for (const [name, x, y] of labels.reverse()) {
    const cell = Math.floor(x / 155) + ',' + Math.floor(y / 42);
    if (occupied.has(cell) || x < 0 || x + 110 > width || y < 12 || y > height) continue;
    occupied.add(cell);
    context.strokeStyle = '#f8fbf5'; context.lineWidth = 2.5; context.strokeText(name, x, y);
    context.fillStyle = '#535846'; context.fillText(name, x, y);
  }
  context.font = '600 13px system-ui';
  for (const [type, label, lon, lat] of places) {
    if (view.scale < 4500 && !['city', 'town', 'village'].includes(type) && !/otinapa/i.test(label)) continue;
    const [x, y] = xy([lon, lat]);
    if (x < 0 || x > width || y < 0 || y > height) continue;
    context.strokeStyle = '#f8fbf5'; context.lineWidth = 3.2;
    context.strokeText(label, x + 4, y - 4);
    context.fillStyle = '#314638'; context.fillText(label, x + 4, y - 4);
  }
  if (view.scale < 9500 && lots.length) {
    const [x, y] = [(project[0] + project[2]) / 2, (project[1] + project[3]) / 2];
    dot([x, y], '#176048', 5);
    const [px, py] = xy([x, y]);
    context.fillStyle = '#174f3e'; context.fillText('Quintas de Otinapa', px + 8, py);
  } else {
    for (const f of shown) paintPolygon(f, colors[currentStatus(f)] + 'b0', '#193742', .65);
    for (const f of uses) {
      paintPolygon(f, (useColors[f.properties.uso] || '#a89878') + 'b0', '#394940', .7);
    }
    // Seleccion: solo borde grueso oscuro, sin relleno (no confundir con el ambar de Apartado)
    if (selected) paintPolygon(selected, 'transparent', '#0b1f16', 4);
    drawParcelLabels();
  }
  const destination = selected?.properties.destino;
  const origin = gps;
  if (destination && origin) {
    context.setLineDash([5, 6]);
    context.beginPath(); path([origin, destination]);
    context.strokeStyle = '#226eb4'; context.lineWidth = 1.5; context.stroke();
    context.setLineDash([]);
    dot(destination, '#cc462a', 4.5);
  }
  if (gps) dot(gps, '#064bfa', 5);
}
function inRing([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
function lotName(p) {
  if (p.capa === 'uso') return p.uso === 'Áreas verdes' ? 'Área verde' : p.nombre || p.uso;
  return [p.manzana && 'Manzana ' + String(p.manzana).replace(/^M[- ]/i, ''),
    p.lote != null && 'Lote ' + p.lote].filter(Boolean).join(' · ') || 'Parcela';
}
function drawParcelLabels() {
  if (view.scale < 18000) return;
  const entries = [selected, ...uses, ...(view.scale >= 38000 ? shown : [])].filter(Boolean);
  const occupied = [];
  context.font = '600 11px system-ui';
  context.textAlign = 'center';
  for (const feature of new Set(entries)) {
    const p = feature.properties;
    if (!p.destino) continue;
    const lines = p.capa === 'uso' ? [lotName(p)] : lotName(p).split(' · ');
    const [x, y] = xy(p.destino);
    const half = Math.max(...lines.map(line => context.measureText(line).width)) / 2 + 4;
    const height = lines.length * 13;
    const box = [x - half, y - 11, x + half, y + height];
    if (box[0] < 2 || box[1] < 2 || box[2] > width - 2 || box[3] > canvas.clientHeight - 2 ||
        occupied.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
    occupied.push(box);
    context.fillStyle = '#172d23';
    context.strokeStyle = '#fffffff0';
    context.lineWidth = 2.5;
    lines.forEach((line, i) => {
      context.strokeText(line, x, y + i * 13);
      context.fillText(line, x, y + i * 13);
    });
  }
  context.textAlign = 'start';
}
function showFeature(feature, center = false, announce = true) {
  selected = feature;
  $('edit-status').hidden = !puedeEditar || feature?.properties.capa !== 'lote';
  const section = $('details');
  section.replaceChildren();
  section.hidden = !feature;
  if (feature) {
    const p = feature.properties;
    const head = document.createElement('h2');
    head.textContent = lotName(p);
    const info = document.createElement('p');
    info.textContent = [currentStatus(feature), number.format(p.area_m2) + ' m²',
      p.estilo_civil === 'LOTES COMERCIALES' ? 'Lote comercial' : ''].filter(Boolean).join(' · ');
    section.append(head, info);
    if (center) fit(lotBounds.get(feature));
    if (announce) speak(feature);
  }
  updateGuidance();
  schedule();
}
function filter() {
  const words = $('query').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  shown = lots.filter(({properties: p}) =>
    words.every(word => [p.id, p.manzana, p.lote, lotName(p)].join(' ').toLowerCase().includes(word)));
  if (selected?.properties.capa === 'lote' && !shown.includes(selected)) showFeature(null);
  list();
  schedule();
}
function list() {
  const count = status => shown.filter(f => currentStatus(f) === status).length;
  $('summary').textContent = lots.length
    ? [shown.length + ' lotes', count('Disponible') + ' disponibles', count('Apartado') + ' apartados',
      count('Vendido') + ' vendidos'].join(' · ')
    : 'No se encontró el archivo local de parcelas.';
  const querying = Boolean($('query').value.trim());
  $('list').hidden = !querying;
  const identified = shown.filter(f => f.properties.manzana && f.properties.lote != null);
  $('list').replaceChildren(...(querying ? identified.slice(0, 40) : []).map(f => {
    const button = document.createElement('button');
    const name = document.createElement('span'), state = document.createElement('span');
    name.textContent = lotName(f.properties); state.textContent = currentStatus(f);
    button.type = 'button'; button.append(name, state);
    button.addEventListener('click', () => showFeature(f, true));
    return button;
  }));
}
const pointers = new Map();
let moved = false;
const eventPoint = e => {
  const rect = canvas.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  moved = pointers.size > 0;
  const pt = eventPoint(e);
  pointers.set(e.pointerId, {initial: pt, last: pt});
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const pointer = pointers.get(e.pointerId);
  if (!pointer) return;
  const current = eventPoint(e);
  const other = [...pointers.values()].find(p => p !== pointer);
  if (other) {
    const before = distance(pointer.last, other.last);
    if (before > 4) rescale(distance(current, other.last) / before, ...midpoint(current, other.last));
    moved = true;
  } else {
    if (distance(current, pointer.initial) > 4) moved = true;
    if (moved) {
      view.x -= (current[0] - pointer.last[0]) / view.scale / ratio;
      view.y += (current[1] - pointer.last[1]) / view.scale;
    }
  }
  pointer.last = current; schedule();
});
canvas.addEventListener('pointerup', e => {
  if (!pointers.delete(e.pointerId) || moved || pointers.size) return;
  const pixel = eventPoint(e);
  if (view.scale < 9500) return;
  const pos = unproject(...pixel);
  const candidates = [...uses, ...shown];
  showFeature(candidates.find(f => polygons(f).some(([outer, ...holes]) =>
    inRing(pos, outer) && !holes.some(ring => inRing(pos, ring)))));
});
canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
canvas.addEventListener('wheel', e => {
  e.preventDefault(); rescale(Math.exp(-e.deltaY * .0013), ...eventPoint(e));
}, {passive: false});
canvas.addEventListener('keydown', e => {
  if (e.key === '+' || e.key === '=') rescale(1.4);
  else if (e.key === '-') rescale(1 / 1.4);
  else if (e.key === 'ArrowLeft') view.x -= width / 7 / view.scale / ratio;
  else if (e.key === 'ArrowRight') view.x += width / 7 / view.scale / ratio;
  else if (e.key === 'ArrowUp') view.y += height / 7 / view.scale;
  else if (e.key === 'ArrowDown') view.y -= height / 7 / view.scale;
  else return;
  e.preventDefault(); schedule();
});
new ResizeObserver(() => {
  const first = !width;
  width = canvas.clientWidth; height = canvas.clientHeight;
  dpi = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpi); canvas.height = Math.round(height * dpi);
  if (first) fit(project);
  schedule();
}).observe(canvas);
$('zoom-in').onclick = () => rescale(1.4);
$('zoom-out').onclick = () => rescale(1 / 1.4);
$('gps').onclick = () => {
  const notice = $('notice');
  if (!navigator.geolocation) { notice.textContent = 'Este navegador no ofrece GPS.'; return; }
  notice.textContent = 'Buscando ubicación…';
  navigator.geolocation.getCurrentPosition(({coords}) => {
    gps = [coords.longitude, coords.latitude];
    accuracy = coords.accuracy;
    [view.x, view.y] = gps;
    view.scale = Math.max(view.scale, 18000);
    notice.textContent = 'Precisión del dispositivo: ±' + Math.round(coords.accuracy) + ' m.';
    updateGuidance();
    schedule();
  }, () => { notice.textContent = 'Ubicación no disponible. Revisa los permisos del navegador.'; },
  {enableHighAccuracy: true, timeout: 12000, maximumAge: 3000});
};
function meters(a, b) {
  return 111195 * Math.hypot((a[0] - b[0]) * ratio, a[1] - b[1]);
}
function direction(a, b) {
  const degrees = (Math.atan2((b[0] - a[0]) * ratio, b[1] - a[1]) * 180 / Math.PI + 360) % 360;
  const names = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
  return names[Math.round(degrees / 45) % 8] + ' (' + (Math.round(degrees) % 360) + '°)';
}
function updateGuidance() {
  const destination = selected?.properties.destino;
  const note = $('guidance');
  $('accuracy').textContent = gps
    ? 'Precisión estimada del GPS: ±' + Math.round(accuracy) + ' m.'
    : gpsError || 'Buscando ubicación del teléfono…';
  if (!destination) note.textContent = 'Selecciona un lote o lugar para ver el rumbo.';
  else if (!gps) note.textContent = 'El rumbo aparecerá cuando el navegador obtenga tu ubicación.';
  else {
    const distance = meters(gps, destination);
    const value = distance >= 1000 ? (distance / 1000).toFixed(1) + ' km' : Math.round(distance) + ' m';
    note.textContent = value + ' en línea recta hacia el ' + direction(gps, destination) +
      (distance <= accuracy ? '. La incertidumbre del GPS abarca el destino.' : '.');
  }
}
function speak(feature) {
  const id = feature.properties.id;
  const lotStatus = currentStatus(feature);
  const status = window.audioAlternos?.clips?.[id]
    ? {'Vendido': 'sold', 'Apartado': 'reserved'}[lotStatus] || 'available'
    : null;
  const key = id + ':' + (status || 'base');
  if (!(status || window.audioOtinapa?.clips?.[id]) || pendingAudio?.key === key || activeId === key) return;
  pendingAudio = {id, status, key};
  playAnnouncement();
}
let playback, activeSound, pendingAudio, activeId, scheduled = [], output;
const decodedBanks = new Map();
function decodeBank(version, index, banks) {
  const key = version + ':' + index;
  if (!decodedBanks.has(key)) {
    const bytes = Uint8Array.from(atob(banks[index]), char => char.charCodeAt(0));
    const pending = playback.decodeAudioData(bytes.buffer);
    pending.catch(() => { if (decodedBanks.get(key) === pending) decodedBanks.delete(key); });
    decodedBanks.set(key, pending);
    if (decodedBanks.size > 4) decodedBanks.delete(decodedBanks.keys().next().value);
  }
  return decodedBanks.get(key);
}
async function playAnnouncement() {
  const announcement = pendingAudio;
  if (!announcement || playback?.state !== 'running') return;
  try {
    const {id, status, key} = announcement;
    const data = status ? window.audioAlternos : window.audioOtinapa;
    const segments = status ? [data?.clips?.[id], data?.clips?.[status]] : [data?.clips?.[id]];
    if (!data || segments.some(segment => !segment)) return;
    const signals = await Promise.all(segments.map(([bank]) => decodeBank(status ? 'lots' : 'base', bank, data.banks)));
    if (pendingAudio !== announcement) return;
    pendingAudio = null;
    for (const voice of scheduled) voice.stop();
    scheduled = [];
    if (!output) {
      output = playback.createGain();
      output.connect(playback.destination);
    }
    output.gain.value = .9;
    activeId = key;
    let when = playback.currentTime + .03;
    segments.forEach(([,offset,duration], i) => {
      const voice = playback.createBufferSource();
      voice.buffer = signals[i];
      voice.connect(output);
      voice.onended = () => {
        scheduled = scheduled.filter(sound => sound !== voice);
        if (activeSound === voice) { activeSound = null; activeId = null; }
      };
      scheduled.push(voice);
      activeSound = voice;
      voice.start(when, offset, duration);
      when += duration + .14;
    });
  } catch {
    // A browser can defer audio until the next user interaction.
  }
}
function unlockAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  playback ||= new Context();
  if (playback.state === 'running') playAnnouncement();
  else playback.resume().then(playAnnouncement).catch(() => {});
}
document.addEventListener('pointerup', unlockAudio);
document.addEventListener('click', unlockAudio);
document.addEventListener('keydown', unlockAudio);
let candidate = null, count = 0;
function startGps() {
  if (!navigator.geolocation) {
    gpsError = 'El navegador no ofrece ubicación GPS.';
    updateGuidance();
    return;
  }
  navigator.geolocation.watchPosition(({coords}) => {
    gps = [coords.longitude, coords.latitude];
    accuracy = coords.accuracy;
    gpsError = '';
    const current = accuracy < 30 && lots.find(f => {
      const [xmin, ymin, xmax, ymax] = lotBounds.get(f);
      return gps[0] >= xmin && gps[0] <= xmax && gps[1] >= ymin && gps[1] <= ymax &&
        polygons(f).some(([outer, ...holes]) => inRing(gps, outer) && !holes.some(ring => inRing(gps, ring)));
    });
    count = current === candidate ? count + 1 : 1;
    candidate = current;
    if (accuracy < 30 && count >= 2 && current !== lastAnnounced) {
      if (current && !activeSound) speak(current);
      if (!current || !activeSound) lastAnnounced = current;
    }
    updateGuidance();
    schedule();
  }, error => {
    gps = null;
    gpsError = error.code === 1 ? 'Activa el permiso de ubicación en el navegador para ver el rumbo.' :
      'Aún no hay una lectura GPS. El visor seguirá buscando.';
    updateGuidance();
    schedule();
  }, {enableHighAccuracy: true, timeout: 20000, maximumAge: 5000});
}
startGps();
$('query').oninput = filter;
list();
const liveStatus = $('sync-status');
const statusDialog = $('status-dialog');
let editId, syncGeneration = 0, saving = false, refreshing = false;
function applySales(next) {
  const before = selected && currentStatus(selected);
  sales = Object.fromEntries(Object.entries(next).filter(([,state]) => state in saleStates));
  try { localStorage.setItem(salesCacheKey, JSON.stringify(sales)); } catch {}
  list();
  if (selected && currentStatus(selected) !== before) showFeature(selected, false, false);
  schedule();
}
async function refreshSales() {
  if (!salesEndpoint || refreshing || saving || document.hidden) return;
  refreshing = true;
  const generation = syncGeneration;
  let message = 'Estados de venta sincronizados.';
  try {
    const response = await fetch(salesEndpoint, {cache:'no-store', signal:AbortSignal.timeout(9000)});
    if (!response.ok) throw Error('Sin conexión con el registro');
    const data = await response.json();
    if (!data.states || Array.isArray(data.states) || typeof data.states !== 'object') throw Error('Registro inválido');
    if (generation === syncGeneration) applySales(data.states);
  } catch {
    message = 'Consulta sin sincronizar. Los estados se actualizarán al volver a conectarte.';
  } finally {
    refreshing = false;
    if (generation === syncGeneration) {
      liveStatus.hidden = false;
      liveStatus.textContent = message;
    }
  }
}
if (salesEndpoint) {
  refreshSales();
  window.addEventListener('online', refreshSales);
  document.addEventListener('visibilitychange', refreshSales);
  window.setInterval(refreshSales, 60_000);
}
$('share-app').onclick = async () => {
  const url = new URL('./', location.href).href; // dirección actual del visor, sin ?modo=asesor
  try {
    if (navigator.share) await navigator.share({title:'Quintas de Otinapa', url});
    else {
      await navigator.clipboard.writeText(url);
      $('notice').textContent = 'Enlace copiado.';
    }
  } catch (error) {
    if (error.name !== 'AbortError') $('notice').textContent = url;
  }
};
$('edit-status').onclick = () => {
  if (!puedeEditar || saving || selected?.properties.capa !== 'lote') return;
  editId = selected.properties.id;
  $('status-lot').textContent = lotName(selected.properties);
  $('sales-status').value = stateOf[currentStatus(selected)];
  $('sales-pin').value = '';
  $('status-result').textContent = '';
  statusDialog.showModal();
};
$('cancel-status').onclick = () => { if (!saving) statusDialog.close(); };
statusDialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
statusDialog.addEventListener('close', () => { $('sales-pin').value = ''; });
$('status-form').onsubmit = async event => {
  event.preventDefault();
  if (!puedeEditar || saving || !editId) return;
  const pin = $('sales-pin').value;
  const state = $('sales-status').value;
  $('sales-pin').value = '';
  if (!/^\d{6}$/.test(pin)) return;
  saving = true;
  syncGeneration++;
  $('save-status').disabled = true;
  $('status-result').textContent = 'Guardando cambio…';
  try {
    const response = await fetch(salesEndpoint, {
      method:'PUT', headers:{'Content-Type':'application/json', Authorization:'Bearer '+pin},
      body:JSON.stringify({id:editId,state}), signal:AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw Error(error?.error || 'No se pudo guardar el cambio.');
    }
    const confirmed = await response.json();
    if (confirmed.id !== editId || confirmed.state !== state) throw Error('El registro no confirmó el cambio.');
    applySales({...sales,[confirmed.id]:confirmed.state});
    statusDialog.close();
    liveStatus.hidden = false;
    liveStatus.textContent = 'Estado guardado y disponible para todos.';
    if (selected?.properties.id === confirmed.id) speak(selected);
  } catch (error) {
    $('status-result').textContent = error.name === 'TimeoutError' || error instanceof TypeError
      ? 'No se pudo confirmar el cambio. Revisa la conexión y vuelve a consultar el estado.' : error.message;
  } finally {
    saving = false;
    $('save-status').disabled = false;
  }
};
requestAnimationFrame(() => requestAnimationFrame(() => $('startup')?.remove()));
if (!roads.length) $('notice').textContent = 'Falta el archivo local del mapa regional.';
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {once: true});
  }
  const badge = $('offline-ready');
  badge.hidden = false;
  badge.textContent = 'Guardando mapa y audio para usar sin conexión…';
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    badge.textContent = 'Listo para usar sin conexión · voz actualizada';
  }).catch(() => {
    badge.textContent = 'No se pudo guardar la copia offline.';
  });
}
