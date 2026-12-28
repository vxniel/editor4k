import { cargarLib, FORMATOS, FILTROS, ESTILOS, COLORES, durClip, total, inicios, enTiempo, dibujar, analizar, exportar, tamano, Cancelado, FUENTE } from './motor.js';
const $ = id => document.getElementById(id), nid = () => Math.random().toString(36).slice(2, 10), lim = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = t => String(t).replace(/[&<>"]/g, m => `&#${m.charCodeAt(0)};`), mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const NUEVO = () => ({ formato: '9:16', clips: [], textos: [], musica: null });
let P = NUEVO(), t = 0, sonando = false, sel = null, pps = 56, cajas = [];
const medios = new Map(), lienzo = $('lienzo'), ctx = lienzo.getContext('2d', { alpha: false }), rollo = $('rollo');

// ---------- Guardado en el dispositivo ----------
const bd = new Promise((ok, mal) => { const r = indexedDB.open('editor4k-video', 1); r.onupgradeneeded = () => { r.result.createObjectStore('medios'); r.result.createObjectStore('proyecto'); }; r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
bd.catch(() => {});
const bdHacer = async (almacen, modo, fn) => { const d = await bd; return new Promise((ok, mal) => { const tx = d.transaction(almacen, modo), r = fn(tx.objectStore(almacen)); tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => mal(tx.error); }); };
let esperaG; const guardar = () => { clearTimeout(esperaG); esperaG = setTimeout(() => bdHacer('proyecto', 'readwrite', s => s.put(JSON.parse(JSON.stringify(P)), 'actual')).catch(() => {}), 300); };
let avisado = false;
async function sumarMedio(id, blob, nombre, info) { const m = { ...info, blob, nombre, url: URL.createObjectURL(blob) }; medios.set(id, m); try { await bdHacer('medios', 'readwrite', s => s.put({ blob, nombre, info }, id)); } catch { if (!avisado) { avisado = true; aviso('No hay espacio para guardar el proyecto. Puedes editar, pero expórtalo antes de cerrar.'); } } return m; }

// ---------- Historial ----------
let hist = [], pos = -1;
function anotar() { const s = JSON.stringify(P); if (hist[pos] === s) return; hist = hist.slice(0, pos + 1); hist.push(s); if (hist.length > 80) hist.shift(); pos = hist.length - 1; guardar(); }
function ir(n) { if (n < 0 || n >= hist.length) return; pausar(); pos = n; P = JSON.parse(hist[n]); if (sel && !buscar(sel)) sel = null; cerrarHoja(); guardar(); todo(); }
$('deshacer').onclick = () => ir(pos - 1); $('rehacer').onclick = () => ir(pos + 1);
const cambio = fn => { conAncla(fn); anotar(); todo(); };
/** Los textos siguen al momento del video donde fueron puestos, aunque se corte, borre o mueva un clip. */
function anclas() { const ini = inicios(P); return P.textos.map(x => { let i = P.clips.findIndex((c, k) => x.ini < ini[k] + durClip(c)); if (i < 0) i = P.clips.length - 1; const c = P.clips[i]; return c ? { x, c: { ...c }, i, src: c.ini + (x.ini - ini[i]) * c.vel, era: x.ini } : null; }).filter(Boolean); }
function reanclar(as) {
  const T = total(P), ini = inicios(P); if (!P.clips.length) { P.textos = []; P.musica = null; return; }
  for (const { x, c, i, src, era } of as) { if (!P.textos.includes(x) || Math.abs(x.ini - era) > 1e-6) continue;
    const dentro = k => k.media === c.media && src >= k.ini - 1e-3 && src < k.fin; let j = P.clips.findIndex(k => k.id === c.id && dentro(k)); if (j < 0) j = P.clips.findIndex(dentro); if (j < 0) j = P.clips.findIndex(k => k.id === c.id);
    x.ini = j < 0 ? (ini[Math.min(i, P.clips.length - 1)] ?? 0) : ini[j] + lim((src - P.clips[j].ini) / P.clips[j].vel, 0, Math.max(0, durClip(P.clips[j]) - .1)); }
  for (const x of P.textos) { x.ini = lim(x.ini, 0, Math.max(0, T - .3)); x.dur = Math.max(.1, Math.min(x.dur, T - x.ini)); }
}
function conAncla(fn) { const as = anclas(); fn(); reanclar(as); }

// ---------- Avisos y hojas ----------
let esperaA; function aviso(m) { $('aviso').textContent = m; $('aviso').hidden = false; clearTimeout(esperaA); esperaA = setTimeout(() => { $('aviso').hidden = true; }, 7000); }
$('aviso').onclick = () => { $('aviso').hidden = true; };
let alCerrar = null;
function hoja(titulo, html, listo, cierra) { cerrarHoja(); $('hoja').innerHTML = `<div class="cab"><h2>${titulo}</h2><button class="lado" data-cerrar>Listo</button></div>${html}`; $('hoja').hidden = false; alCerrar = cierra || null; $('hoja').querySelector('[data-cerrar]').onclick = cerrarHoja; listo?.($('hoja')); }
function cerrarHoja() { if ($('hoja').hidden) return; $('hoja').hidden = true; $('hoja').innerHTML = ''; const f = alCerrar; alCerrar = null; f?.(); }
const fichas = (ops, act) => `<div class="fichas">${ops.map(([k, n]) => `<button data-k="${esc(k)}" aria-pressed="${String(k) === String(act)}">${esc(n)}</button>`).join('')}</div>`;
const alElegir = (caja, fn) => { caja.onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; for (const x of caja.children) x.setAttribute('aria-pressed', x === b); fn(b.dataset.k); }; };
const opciones = (titulo, ops, act, fn, nota = '') => hoja(titulo, fichas(ops, act) + (nota ? `<p class="nota">${nota}</p>` : ''), h => alElegir(h.querySelector('.fichas'), k => cambio(() => fn(k))));
function rango(titulo, nombre, min, max, paso, val, fmt, fn) { hoja(titulo, `<label>${nombre}<output>${fmt(val)}</output><input type="range" min="${min}" max="${max}" step="${paso}" value="${val}"></label>`, h => { const i = h.querySelector('input'); i.oninput = () => { fn(+i.value); h.querySelector('output').textContent = fmt(+i.value); todo(); }; }, anotar); }

// ---------- Agregar material ----------
async function agregar(archivos) {
  const fs = [...archivos]; if (!fs.length) return; pausar(); cerrarHoja(); let donde = P.clips.length;
  let n = 0; const primero = donde;
  for (const f of fs) {
    hoja('Abriendo', `<p>${esc(f.name)}</p><p class="nota">${fs.length > 1 ? `${++n} de ${fs.length}` : 'Un momento...'}</p>`);
    try { const info = await analizar(f, f.name); if (info.tipo === 'audio') { await ponerMusica(f, info); continue; } const id = nid(); await sumarMedio(id, f, f.name, info);
      P.clips.splice(donde++, 0, { id: nid(), tipo: info.tipo, media: id, ini: 0, fin: info.tipo === 'foto' ? 3 : info.dur, vol: 1, vel: 1, filtro: 'normal', encaje: 'llenar', fundido: false }); }
    catch (x) { console.error(x); aviso(x.message); }
  }
  cerrarHoja(); if (donde > primero) { t = inicios(P)[primero] + (primero ? .01 : 0); sel = null; navigator.storage?.persist?.().catch(() => {}); } anotar(); todo();
}
async function ponerMusica(f, info) { info ??= await analizar(f, f.name); if (!info.audio) throw new Error(`"${f.name}" no tiene sonido.`); const id = nid(); await sumarMedio(id, f, f.name, { ...info, tipo: 'audio' }); P.musica = { media: id, vol: P.clips.some(c => c.tipo === 'video' && c.vol > 0 && medios.get(c.media)?.audio) ? .35 : .8 }; }
$('archivo').onchange = e => { agregar(e.target.files); e.target.value = ''; };
$('archivoSon').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; hoja('Abriendo', `<p>${esc(f.name)}</p>`); try { await ponerMusica(f); sel = 'musica'; } catch (x) { aviso(x.message); } cerrarHoja(); anotar(); todo(); };
$('elegir').onclick = () => $('archivo').click();
async function plantillas() { let l; try { l = await (await fetch('compartido/lista.json')).json(); } catch { return aviso('No pude cargar las historias. Revisa tu internet.'); }
  hoja('Mis historias', `<div class="plantillas">${l.map(x => `<button data-id="${x.id}">${esc(x.titulo)}</button>`).join('')}</div>`, h => { h.querySelector('.plantillas').onclick = async e => { const b = e.target.closest('button'); if (b) abrirHistoria(b.dataset.id, b.textContent); }; }); }
async function abrirHistoria(id, titulo) { hoja('Abriendo', `<p>${esc(titulo)}</p>`); try { const r = await fetch(`plantillas/${id}.mp4`); if (!r.ok) throw 0; await agregar([new File([await r.blob()], titulo + '.mp4', { type: 'video/mp4' })]); } catch { cerrarHoja(); aviso('No pude abrir esa historia. Intenta de nuevo.'); } }
$('usarHistoria').onclick = plantillas;
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) agregar(e.dataTransfer.files); });

// ---------- Vista previa ----------
const tele = new Map(), fotos = new Map(); // clip.id -> <video>
function videoDe(c) {
  let v = tele.get(c.id); const m = medios.get(c.media);
  if (!v || v.dataset.media !== c.media) { v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.dataset.media = c.media; v.src = m.url; const pinta = () => { if (!sonando) pintar(); }; v.onseeked = () => { if (v._quiero != null && Math.abs(v._quiero - v.currentTime) > .02 && !sonando) { const q = v._quiero; v._quiero = null; v.currentTime = q; } else v._quiero = null; pinta(); }; v.onloadeddata = pinta; }
  tele.delete(c.id); tele.set(c.id, v);
  while (tele.size > 4) { const [k, x] = tele.entries().next().value; x.pause(); x.removeAttribute('src'); x.load(); tele.delete(k); }
  return v;
}
function llevar(v, a) { a = Math.max(0, a); if (Math.abs(v.currentTime - a) < .012) return; if (v.seeking) v._quiero = a; else v.currentTime = a; }
function fotoDe(c) { let f = fotos.get(c.media); if (!f) { f = {}; fotos.set(c.media, f); const m = medios.get(c.media), k = Math.min(1, 1280 / Math.max(m.w, m.h)); createImageBitmap(m.blob, { resizeWidth: Math.max(1, Math.round(m.w * k)), resizeHeight: Math.max(1, Math.round(m.h * k)), resizeQuality: 'medium' }).then(b => { f.b = b; pintar(); }).catch(() => aviso(`No pude mostrar la foto "${m.nombre}".`)); } return f; }
const srcDe = e => e.clip.ini + e.local * e.clip.vel;
function fuente(e) { if (!e) return null; if (e.clip.tipo === 'foto') { const b = fotoDe(e.clip).b; return b ? { w: b.width, h: b.height, pintar: (g, ...a) => g.drawImage(b, ...a) } : null; } const v = videoDe(e.clip); return v.readyState >= 2 ? { w: v.videoWidth, h: v.videoHeight, pintar: (g, ...a) => g.drawImage(v, ...a) } : null; }
function pintar() {
  const e = enTiempo(P, t), f = fuente(e); if (e && !f && P.clips.length) { return; }
  cajas = dibujar(ctx, lienzo.width, lienzo.height, P, t, f);
  if (sel && !sonando) { const b = cajas.find(x => x.id === sel); if (b) { ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]); ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]); } }
}
function mostrar() { const e = enTiempo(P, t); if (e?.clip.tipo === 'video' && !sonando) llevar(videoDe(e.clip), Math.min(srcDe(e), e.clip.fin - .03)); pintar(); $('reloj').textContent = `${mmss(t)} / ${mmss(total(P))}`; }
const musica = new Audio(); musica.loop = true;
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>', PAUSA = '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
let antes = 0, quieto = 0, actual = null;
function boton() { $('tocar').innerHTML = sonando ? PAUSA : PLAY; $('tocar').setAttribute('aria-label', sonando ? 'Pausar' : 'Reproducir'); }
function tocar() {
  if (!P.clips.length) return; if (t >= total(P) - .05) t = 0; sonando = true; antes = performance.now(); quieto = 0; actual = null; boton();
  if (P.musica) { const m = medios.get(P.musica.media); if (musica.src !== m.url) musica.src = m.url; musica.volume = P.musica.vol; musica.currentTime = t % Math.max(.1, m.dur); musica.play().catch(() => {}); }
  requestAnimationFrame(paso);
}
function pausar() { if (!sonando) return; sonando = false; musica.pause(); tele.forEach(v => v.pause()); boton(); mostrar(); }
function paso(ahora) {
  if (!sonando) return; const dt = Math.min(.1, Math.max(0, (ahora - antes) / 1000)); antes = ahora; const e = enTiempo(P, t), c = e.clip; let fin = false;
  if (c.tipo === 'video') {
    const v = videoDe(c);
    if (actual !== c.id) { actual = c.id; tele.forEach(x => { if (x !== v) x.pause(); }); v.playbackRate = c.vel; v.volume = Math.min(1, c.vol); v.muted = !c.vol; if (Math.abs(v.currentTime - srcDe(e)) > .08) v.currentTime = srcDe(e); v.play().catch(x => { if (x.name === 'NotAllowedError') { pausar(); aviso('Toca reproducir otra vez.'); } }); quieto = 0; }
    const listo = !v.seeking && v.readyState >= 3 && !v.paused, l = (v.currentTime - c.ini) / c.vel;
    if (listo || v.ended) { if (e.inicio + l > t) { t = e.inicio + l; quieto = 0; } else quieto += dt; } else quieto += dt;
    fin = v.ended || l >= e.dur - .015 || t >= e.inicio + e.dur - .015 || (quieto > 1.5 && l > e.dur - .3);
    if (quieto > 8) { pausar(); aviso('El video no avanza. Intenta reproducir de nuevo.'); return; }
    if (quieto > .25) musica.pause(); else if (P.musica && musica.paused) musica.play().catch(() => {});
  } else { actual = c.id; t += dt; fin = t >= e.inicio + e.dur - .005; }
  const sig = P.clips[e.i + 1];
  if (sig?.tipo === 'video' && e.inicio + e.dur - t < 1.5 && !fin) { const seguido = sig.media === c.media && Math.abs(sig.ini - c.fin) < .05 && sig.vel === c.vel; if (!seguido) { const v = videoDe(sig); videoDe(c); if (!v._listo || v._listo !== sig.ini) { v._listo = sig.ini; llevar(v, sig.ini); } } }
  if (fin) {
    if (!sig) { t = total(P); pausar(); t = total(P); scrollA(); $('reloj').textContent = `${mmss(t)} / ${mmss(t)}`; return; }
    if (c.tipo === 'video' && sig.tipo === 'video' && sig.media === c.media && Math.abs(sig.ini - c.fin) < .05 && sig.vel === c.vel) { const v = tele.get(c.id); const otro = tele.get(sig.id); if (otro && otro !== v) { otro.pause(); } tele.delete(c.id); tele.set(sig.id, v); actual = sig.id; v.volume = Math.min(1, sig.vol); v.muted = !sig.vol; }
    t = e.inicio + e.dur + .0005;
  }
  pintar(); scrollA(); $('reloj').textContent = `${mmss(t)} / ${mmss(total(P))}`; requestAnimationFrame(paso);
}
$('tocar').onclick = () => sonando ? pausar() : tocar();
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
function medir() { const [W, H] = tamano(P.formato, 540); if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; } const r = $('vista').getBoundingClientRect(), k = Math.min((r.width - 24) / W, (r.height - 8) / H); lienzo.style.width = W * k + 'px'; lienzo.style.height = H * k + 'px'; }

// mover textos con el dedo sobre la vista previa
let arr = null; const enLienzo = e => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
lienzo.onpointerdown = e => { const [x, y] = enLienzo(e), px = x * lienzo.width, py = y * lienzo.height, b = [...cajas].reverse().find(b => px > b.x - 20 && px < b.x + b.w + 20 && py > b.y - 20 && py < b.y + b.h + 20); if (!b) { if (sel) { sel = null; cerrarHoja(); todo(); } return; } pausar(); const tx = P.textos.find(q => q.id === b.id); sel = tx.id; arr = { tx, dx: tx.x - x, dy: tx.y - y }; lienzo.setPointerCapture(e.pointerId); todo(); };
lienzo.onpointermove = e => { if (!arr) return; const [x, y] = enLienzo(e); let nx = lim(x + arr.dx, .05, .95), ny = lim(y + arr.dy, .04, .96); if (Math.abs(nx - .5) < .025) nx = .5; if (Math.abs(ny - .5) < .02) ny = .5; arr.tx.x = nx; arr.tx.y = ny; pintar(); };
lienzo.onpointerup = lienzo.onpointercancel = () => { if (arr) { arr = null; anotar(); } };

// ---------- Línea de tiempo ----------
const buscar = id => id === 'musica' ? P.musica : P.clips.find(c => c.id === id) || P.textos.find(x => x.id === id);
const esTexto = o => o && 'txt' in o; let puesto = 0;
const mitad = () => rollo.clientWidth / 2;
function scrollA() { puesto = Math.round(t * pps); rollo.scrollLeft = puesto; }
rollo.onscroll = () => { if (sonando || Math.abs(rollo.scrollLeft - puesto) < 1.5) return; puesto = -99; t = lim(rollo.scrollLeft / pps, 0, total(P)); mostrar(); actualizarHerr(); };
rollo.addEventListener('pointerdown', () => { if (sonando) pausar(); }); rollo.addEventListener('wheel', () => { if (sonando) pausar(); }, { passive: true });
let hueco = null; // desplazamiento visual mientras se recorta por la izquierda
let filas = new Map(), nFilas = 0; const Y = { letra: 96, paso: 34 };
function acomodar() { filas = new Map(); const fin = []; for (const x of [...P.textos].sort((a, b) => a.ini - b.ini)) { let k = fin.findIndex(f => f <= x.ini + 1e-3); if (k < 0) k = fin.length < 4 ? fin.length : fin.indexOf(Math.min(...fin)); fin[k] = x.ini + x.dur; filas.set(x.id, k); } nFilas = fin.length; }
const altoPista = () => Math.max(132, Y.letra + nFilas * Y.paso + (P.musica ? 38 : 0) + 4);
const nota = (c, d) => `${d.toFixed(1)} s${c.vel !== 1 ? `, ${c.vel}x` : ''}${c.tipo === 'video' && !c.vol ? ', sin sonido' : ''}`;
function tira() {
  const M = mitad(), T = total(P), ini = inicios(P); acomodar(); $('pista').style.height = altoPista() + 'px'; $('cinta').style.width = T * pps + 2 * M + 'px';
  let h = ''; P.clips.forEach((c, i) => {
    const m = medios.get(c.media), d = durClip(c), w = d * pps, x = M + ini[i] * pps, todoW = m.dur / c.vel * pps, foto = c.tipo === 'foto', iw = Math.max(lim(66 * (m.w / m.h || 1), 30, 120), (sel === c.id && !foto ? todoW : w) / 80);
    // El clip elegido trae todas sus miniaturas para poder estirarlo sin volver a dibujar.
    const k0 = foto || sel === c.id ? 0 : Math.floor(c.ini / c.vel * pps / iw), k1 = foto ? Math.min(80, Math.ceil(Math.max(w, sel === c.id ? 15 * pps : 0) / iw)) : Math.ceil((sel === c.id ? todoW : c.fin / c.vel * pps) / iw); let im = '';
    for (let k = k0; k < k1; k++) { const q = foto ? m.minis[0] : m.minis[lim(Math.floor((k + .5) * iw / todoW * m.minis.length), 0, m.minis.length - 1)]; if (q) im += `<img src="${q}" style="left:${k * iw}px;width:${iw + .5}px" alt="" draggable="false" decoding="async">`; }
    h += `<button class="bloque clip${sel === c.id ? ' elegido' : ''}" data-id="${c.id}" style="left:${x}px;width:${Math.max(6, w)}px" aria-label="Clip ${i + 1}, ${d.toFixed(1)} segundos"><span class="minis" style="transform:translateX(${foto ? 0 : -c.ini / c.vel * pps}px)">${im}</span><em>${nota(c, d)}</em></button>`; });
  for (const x of P.textos) h += `<button class="bloque letra${sel === x.id ? ' elegido' : ''}" data-id="${x.id}" style="left:${M + x.ini * pps}px;width:${Math.max(16, x.dur * pps)}px;top:${Y.letra + filas.get(x.id) * Y.paso}px${sel === x.id ? ';touch-action:none' : ''}">${esc(x.txt || 'Texto')}</button>`;
  if (P.musica && T) h += `<button class="bloque son${sel === 'musica' ? ' elegido' : ''}" data-id="musica" style="left:${M}px;width:${T * pps}px;top:${Y.letra + nFilas * Y.paso}px">♪ ${esc(medios.get(P.musica.media)?.nombre || 'Música')}</button>`;
  $('bloques').innerHTML = h;
  const cada = [1, 2, 5, 10, 30, 60].find(s => s * pps >= 56) || 120; let r = ''; for (let s = 0; s <= T + .01 && s < 3600; s += cada) r += `<span style="left:${M + s * pps}px">${mmss(s)}</span>`; $('regla').innerHTML = r;
  ponerAsas();
}
/** Versión liviana mientras se arrastra: solo mueve lo que ya está dibujado. */
function tiraRapida() {
  const M = mitad(), ini = inicios(P), nodo = {}; for (const n of $('bloques').children) nodo[n.dataset.id] = n;
  P.clips.forEach((c, i) => { const n = nodo[c.id]; if (!n) return; const d = durClip(c); n.style.left = M + ini[i] * pps + (hueco && i >= hueco.i ? hueco.dx : 0) + 'px'; n.style.width = Math.max(6, d * pps) + 'px'; if (sel === c.id) { n.lastChild.textContent = nota(c, d); if (c.tipo !== 'foto') n.firstChild.style.transform = `translateX(${-c.ini / c.vel * pps}px)`; } });
  for (const x of P.textos) if (x.id === sel && nodo[x.id]) { nodo[x.id].style.left = M + x.ini * pps + 'px'; nodo[x.id].style.width = Math.max(16, x.dur * pps) + 'px'; }
  ponerAsas();
}
function ponerAsas() {
  const o = sel && sel !== 'musica' ? buscar(sel) : null; $('asaI').hidden = $('asaD').hidden = !o; if (!o) return; const M = mitad(); let a, b, y, h;
  if (esTexto(o)) { a = o.ini; b = o.ini + o.dur; y = Y.letra + (filas.get(o.id) || 0) * Y.paso; h = 30; } else { const i = P.clips.indexOf(o); a = inicios(P)[i]; b = a + durClip(o); y = 24; h = 66; }
  const dx = hueco && !esTexto(o) ? hueco.dx : 0; for (const [id, x] of [['asaI', M + a * pps + dx - 22], ['asaD', M + b * pps + dx - 8]]) Object.assign($(id).style, { left: x + 'px', top: y + 'px', height: h + 'px' });
}
$('bloques').onclick = e => { const b = e.target.closest('.bloque'); if (!b || movio) return; pausar(); sel = sel === b.dataset.id && !esTexto(buscar(sel)) ? null : b.dataset.id; cerrarHoja(); const o = buscar(sel); if (esTexto(o)) { if (t < o.ini || t >= o.ini + o.dur) t = o.ini + .05; } else if (o && sel !== 'musica') { const a = inicios(P)[P.clips.indexOf(o)]; if (t < a || t >= a + durClip(o)) t = a + .01; } todo(); };
$('cinta').onclick = e => { if (e.target.closest('.bloque,.asa') || movio) return; if (sel) { sel = null; cerrarHoja(); todo(); } };
let movio = false;
// mover un texto elegido por la línea de tiempo
$('bloques').addEventListener('pointerdown', e => { const b = e.target.closest('.letra.elegido'); movio = false; if (!b) return; const o = buscar(b.dataset.id), x0 = e.clientX, i0 = o.ini; const mv = q => { const d = (q.clientX - x0) / pps; if (Math.abs(q.clientX - x0) > 5) movio = true; if (movio) { o.ini = lim(i0 + d, 0, Math.max(0, total(P) - .3)); b.style.left = mitad() + o.ini * pps + 'px'; ponerAsas(); pintar(); } }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (movio) { anotar(); todo(); setTimeout(() => { movio = false; }, 50); } }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
for (const id of ['asaI', 'asaD']) $(id).onpointerdown = e => {
  e.preventDefault(); e.stopPropagation(); pausar(); cerrarHoja(); const o = buscar(sel), izq = id === 'asaI', x0 = e.clientX, z = { ...o }, el = $(id), tIni = t, as = esTexto(o) ? null : anclas(); let cuadro = 0, ultX = x0; el.setPointerCapture(e.pointerId); movio = true;
  const aplicar = () => { cuadro = 0; const d = (ultX - x0) / pps;
    if (esTexto(o)) { if (izq) { const f = z.ini + z.dur; o.ini = lim(z.ini + d, 0, f - .3); o.dur = f - o.ini; } else o.dur = Math.max(.3, z.dur + d); t = izq ? o.ini + .01 : tIni; pintar(); }
    else { const i = P.clips.indexOf(o), a = inicios(P)[i], m = medios.get(o.media), min = .2 * o.vel;
      if (izq) { if (o.tipo === 'foto') o.fin = Math.max(.3, z.fin - d); else o.ini = lim(z.ini + d * o.vel, 0, o.fin - min); hueco = { i, dx: (durClip(z) - durClip(o)) * pps }; t = a + .001; }
      else { o.fin = lim(z.fin + d * o.vel, o.ini + min, m.dur); t = a + durClip(o) - .04; } mostrar(); }
    tiraRapida(); };
  el.onpointermove = q => { ultX = q.clientX; cuadro ||= requestAnimationFrame(aplicar); };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; if (cuadro) { cancelAnimationFrame(cuadro); aplicar(); } hueco = null; if (as) reanclar(as); t = lim(t, 0, total(P)); anotar(); todo(); setTimeout(() => { movio = false; }, 50); };
};
$('mas').onclick = () => { pps = Math.min(240, pps * 1.5); tira(); scrollA(); }; $('menos').onclick = () => { pps = Math.max(6, pps / 1.5); tira(); scrollA(); };

// ---------- Herramientas ----------
const I = { mas: 'M12 5v14M5 12h14', texto: 'M5 6V4h14v2M12 4v16M9 20h6', nota: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z', marco: 'M6 3h12v18H6z', tijera: 'M12 3v18M8 7L4 12l4 5M16 7l4 5-4 5', vol: 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 010 6', vel: 'M4 18a9 9 0 1116 0M12 14l4-5', filtro: 'M12 3a9 9 0 100 18zM12 3a9 9 0 010 18', encaje: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', fundido: 'M3 5h8v14H3zM15 5h6v14h-6M11 12h4', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7', copia: 'M8 8h12v12H8zM4 16V4h12', borrar: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', lapiz: 'M4 20l1-5L16 4l4 4L9 19z', atras: 'M20 12H5M11 6l-6 6 6 6', nuevo: 'M6 3h8l4 4v14H6zM14 3v4h4', reloj: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2', guion: 'M4 5h16v14H4zM10 9l5 3-5 3z' };
const sacar = id => cambio(() => { if (id === 'musica') P.musica = null; P.clips = P.clips.filter(c => c.id !== id); P.textos = P.textos.filter(x => x.id !== id); sel = null; t = lim(t, 0, total(P)); });
function mover(d) { const c = buscar(sel), i = P.clips.indexOf(c), j = i + d; if (j < 0 || j >= P.clips.length) return; cambio(() => { P.clips.splice(i, 1); P.clips.splice(j, 0, c); t = inicios(P)[j] + .01; }); }
const puedeCortar = () => { const e = enTiempo(P, t); return e && e.local > .1 && e.local < e.dur - .1; };
function dividir() { const e = enTiempo(P, t); if (!puedeCortar()) return aviso('Mueve la línea blanca al punto donde quieres cortar.'); cambio(() => { const c = e.clip, corte = c.ini + e.local * c.vel, b = { ...c, id: nid(), fundido: false }; if (c.tipo === 'foto') { b.fin = c.fin - corte; b.ini = 0; } else b.ini = corte; c.fin = corte; P.clips.splice(e.i + 1, 0, b); sel = b.id; t += .001; }); }
function hojaTexto(x, nuevo) {
  hoja(nuevo ? 'Agregar texto' : 'Editar texto', `<textarea rows="2" maxlength="160" placeholder="Escribe aquí" aria-label="Texto">${esc(x.txt)}</textarea><div data-g="estilo">${fichas(Object.entries(ESTILOS), x.estilo)}</div><div class="fichas colores" role="group" aria-label="Color">${COLORES.map(c => `<button data-k="${c}" style="--c:${c}" aria-pressed="${c === x.color}" aria-label="Color ${c}"></button>`).join('')}</div><label>Tamaño<input type="range" min="4" max="20" step=".5" value="${x.tam}"></label><p class="nota">Arrastra el texto en la vista previa para moverlo.</p>`, h => {
    const a = h.querySelector('textarea'); a.oninput = () => { x.txt = a.value; pintar(); tira(); }; h.querySelector('[type=range]').oninput = e => { x.tam = +e.target.value; pintar(); }; alElegir(h.querySelector('[data-g] .fichas'), k => { x.estilo = k; pintar(); }); alElegir(h.querySelector('.colores'), k => { x.color = k; pintar(); }); if (nuevo) a.focus();
  }, () => { if (!x.txt.trim()) { P.textos = P.textos.filter(q => q !== x); if (sel === x.id) sel = null; } anotar(); todo(); });
}
function nuevoTexto() { pausar(); const T = total(P); if (t > T - .5) t = Math.max(0, T - 3); const x = { id: nid(), txt: '', ini: t, dur: Math.max(.5, Math.min(3, T - t)), x: .5, y: [.3, .45, .6, .75, .15][P.textos.filter(q => q.ini < t + .1 && q.ini + q.dur > t).length % 5], tam: 9, color: '#ffffff', estilo: 'sombra' }; P.textos.push(x); sel = x.id; scrollA(); todo(); hojaTexto(x, true); }
function barra() {
  const o = sel && buscar(sel), b = (k, i, n, f, x = {}) => ({ k, i, n, f, ...x }), dup = () => cambio(() => { if (esTexto(o)) { const c = { ...o, id: nid(), ini: Math.min(o.ini + o.dur, Math.max(0, total(P) - .5)) }; P.textos.push(c); sel = c.id; t = c.ini + .05; } else { const i = P.clips.indexOf(o), c = { ...o, id: nid() }; P.clips.splice(i + 1, 0, c); sel = c.id; t = inicios(P)[i + 1] + .01; } });
  const volver = b('volver', 'atras', 'Volver', () => { sel = null; cerrarHoja(); todo(); }), borrar = b('borrar', 'borrar', 'Borrar', () => sacar(sel), { malo: true });
  if (!o) return P.clips.length ? [b('agregar', 'mas', 'Agregar', () => $('archivo').click()), b('dividir', 'tijera', 'Dividir', dividir, { no: !puedeCortar() }), b('texto', 'texto', 'Texto', nuevoTexto), b('musica', 'nota', 'Música', () => { if (P.musica) { sel = 'musica'; todo(); } else $('archivoSon').click(); }), b('formato', 'marco', 'Formato', () => opciones('Formato', Object.entries(FORMATOS).map(([k, v]) => [k, `${k} ${v[2]}`]), P.formato, k => { P.formato = k; })), b('historias', 'guion', 'Historias', plantillas), b('nuevo', 'nuevo', 'Empezar', () => { if (confirm('¿Empezar un video nuevo? Se borra lo que tienes en el editor. Tus archivos originales no se tocan.')) reiniciar(); })] : [];
  if (sel === 'musica') return [volver, b('volumen', 'vol', 'Volumen', () => rango('Volumen de la música', 'Volumen', 0, 1, .05, P.musica.vol, v => Math.round(v * 100) + ' %', v => { P.musica.vol = v; musica.volume = v; })), b('cambiar', 'nota', 'Cambiar', () => $('archivoSon').click()), borrar];
  if (esTexto(o)) return [volver, b('editar', 'lapiz', 'Editar', () => hojaTexto(o)), b('duplicar', 'copia', 'Duplicar', dup), borrar];
  const i = P.clips.indexOf(o), vid = o.tipo === 'video';
  return [volver, b('dividir', 'tijera', 'Dividir', dividir, { no: !puedeCortar() }), borrar,
    ...(vid ? [b('volumen', 'vol', 'Volumen', () => rango('Volumen del clip', 'Volumen', 0, 1, .05, o.vol, v => Math.round(v * 100) + ' %', v => { o.vol = v; const x = tele.get(o.id); if (x) { x.volume = v; x.muted = !v; } }), { no: !medios.get(o.media).audio }), b('velocidad', 'vel', 'Velocidad', () => opciones('Velocidad', [.25, .5, .75, 1, 1.25, 1.5, 2, 3].map(v => [v, v + 'x']), o.vel, k => { o.vel = +k; t = lim(t, 0, total(P)); }))] : [b('duracion', 'reloj', 'Duración', () => rango('Duración de la foto', 'Segundos', .5, 15, .5, Math.min(15, o.fin), v => v + ' s', v => { o.fin = v; }))]),
    b('filtro', 'filtro', 'Filtro', () => opciones('Filtro', Object.entries(FILTROS).map(([k, v]) => [k, v[0]]), o.filtro, k => { o.filtro = k; })), b('encuadre', 'encaje', 'Encuadre', () => opciones('Encuadre', [['llenar', 'Llenar la pantalla'], ['entero', 'Ver completo']], o.encaje, k => { o.encaje = k; })),
    b('transicion', 'fundido', 'Transición', () => opciones('Transición', [['no', 'Corte directo'], ['si', 'Fundido a negro']], o.fundido ? 'si' : 'no', k => { o.fundido = k === 'si'; }, i ? 'Se aplica entre el clip anterior y este.' : 'Se aplica al comienzo del video.')),
    b('antes', 'izq', 'Mover antes', () => mover(-1), { no: i === 0 }), b('despues', 'der', 'Mover después', () => mover(1), { no: i === P.clips.length - 1 }), b('duplicar', 'copia', 'Duplicar', dup)];
}
let ops = [], firma = ''; function actualizarHerr() { ops = barra(); const f = JSON.stringify([sel, ops.map(o => [o.k, !!o.no])]); if (f === firma) return; const mismo = firma && JSON.parse(firma)[0] === sel, x = $('herr').scrollLeft; firma = f; $('herr').innerHTML = ops.map((o, i) => `<button data-i="${i}" data-k="${o.k}"${o.no ? ' disabled' : ''}${o.malo ? ' class="malo"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[o.i]}"/></svg>${o.n}</button>`).join(''); $('herr').scrollLeft = mismo ? x : 0; }
$('herr').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { pausar(); ops[b.dataset.i].f(); } };
async function reiniciar() { pausar(); cerrarHoja(); P = NUEVO(); sel = null; t = 0; hist = []; pos = -1; tele.forEach(v => { v.removeAttribute('src'); v.load(); }); tele.clear(); fotos.clear(); medios.forEach(m => URL.revokeObjectURL(m.url)); medios.clear(); musica.removeAttribute('src'); anotar(); todo(); bdHacer('medios', 'readwrite', s => s.clear()).catch(() => {}); }

function todo() {
  $('pista').style.height = altoPista() + 'px';
  const hay = P.clips.length > 0; $('vacio').hidden = hay; $('mando').hidden = $('pista').hidden = $('herr').hidden = !hay; lienzo.style.visibility = hay ? '' : 'hidden'; $('exportar').disabled = !hay; $('deshacer').disabled = pos <= 0; $('rehacer').disabled = pos >= hist.length - 1;
  t = lim(t, 0, total(P)); actualizarHerr(); if (hay) tira(); medir(); if (hay) scrollA(); mostrar();
}

// ---------- Exportar ----------
let calidad = 1080, urlFinal = null;
$('exportar').onclick = () => { pausar(); sel = null; todo(); const d = total(P); hoja('Exportar', `${fichas([[720, 'HD'], [1080, 'Full HD'], [2160, '4K']], calidad)}<p class="nota">${mmss(Math.round(d))} de video. Full HD es lo mejor para Reels, TikTok y Shorts.${d > 600 ? ' Es un video largo: puede faltar memoria en el celular.' : ''}</p><button class="fuerte" id="hacer">Crear video</button>`, h => { alElegir(h.querySelector('.fichas'), k => { calidad = +k; }); h.querySelector('#hacer').onclick = hacer; }); };
async function hacer() {
  const senal = {}, frenar = e => { e.preventDefault(); }; let candado; addEventListener('beforeunload', frenar); hoja('Creando el video', `<div class="barra"><i></i></div><p id="fase">Preparando</p><p class="nota">Deja esta pantalla abierta hasta que termine.</p><button class="lado" id="cancelar">Cancelar</button>`); $('hoja').querySelector('[data-cerrar]').hidden = true; $('cancelar').onclick = () => { senal.cancelar = true; };
  tele.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); }); tele.clear();
  try { candado = await navigator.wakeLock?.request('screen'); } catch {}
  const t0 = performance.now(); let ult = 0;
  try {
    const b = await exportar(JSON.parse(JSON.stringify(P)), medios, { lado: calidad, senal, progreso: (p, f) => { const n = performance.now(); if (n - ult < 120 && p < 1) return; ult = n; const i = $('hoja').querySelector('.barra i'); if (i) i.style.width = p * 100 + '%'; const q = p > .04 && p < 1 ? (n - t0) / p * (1 - p) / 1000 : 0; if ($('fase')) $('fase').textContent = `${f}${p ? ` ${Math.round(p * 100)} %` : ''}${q > 3 ? `, faltan unos ${q > 90 ? Math.round(q / 60) + ' min' : Math.round(q) + ' s'}` : ''}`; } });
    if (urlFinal) URL.revokeObjectURL(urlFinal); urlFinal = URL.createObjectURL(b); const nombre = `video-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.mp4`, f = new File([b], nombre, { type: 'video/mp4' }), com = navigator.canShare?.({ files: [f] });
    hoja('Tu video está listo', `<p>${(b.size / 1e6).toFixed(1)} MB en ${calidad === 2160 ? '4K' : calidad === 1080 ? 'Full HD' : 'HD'}.</p><div class="acc"><a class="fuerte" id="bajar" href="${urlFinal}" download="${nombre}">Guardar</a>${com ? '<button class="lado" id="compartir">Compartir</button>' : ''}</div><p class="nota">Queda en la carpeta Descargas de tu celular.</p>`); if (com) $('compartir').onclick = () => navigator.share({ files: [f] }).catch(x => { if (x.name !== 'AbortError') aviso('No se pudo compartir. Usa Guardar y compártelo desde tu galería.'); });
  } catch (x) { cerrarHoja(); if (!(x instanceof Cancelado)) { console.error(x); aviso(x.message?.length < 160 ? x.message : 'No se pudo crear el video. Prueba con una calidad menor.'); } } finally { removeEventListener('beforeunload', frenar); candado?.release?.().catch(() => {}); mostrar(); }
}

// ---------- Inicio ----------
addEventListener('resize', () => { medir(); if (P.clips.length) { tira(); scrollA(); } pintar(); });
addEventListener('keydown', e => { if (/TEXTAREA|INPUT/.test(e.target.tagName)) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('tocar').click(); } if ((e.key === 'Delete' || e.key === 'Backspace') && sel) sacar(sel); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); ir(pos + (e.shiftKey ? 1 : -1)); } if (e.key === 'Escape') cerrarHoja(); });
boton(); todo();
(async () => {
  document.fonts.load(`800 40px ${FUENTE}`).then(() => pintar());
  navigator.storage?.getDirectory?.().then(d => d.removeEntry('salida.mp4')).catch(() => {}); // sobra de una exportación anterior
  try { const g = await bdHacer('proyecto', 'readonly', s => s.get('actual')); if (g?.clips?.length && !P.clips.length) { const uso = new Set([...g.clips.map(c => c.media), g.musica?.media]);
    for (const id of await bdHacer('medios', 'readonly', s => s.getAllKeys())) { if (!uso.has(id)) { bdHacer('medios', 'readwrite', s => s.delete(id)).catch(() => {}); continue; } const m = await bdHacer('medios', 'readonly', s => s.get(id)); medios.set(id, { ...m.info, blob: m.blob, nombre: m.nombre, url: URL.createObjectURL(m.blob) }); }
    g.clips = g.clips.filter(c => medios.has(c.media)); if (g.musica && !medios.has(g.musica.media)) g.musica = null; if (!P.clips.length) P = g; } } catch {}
  anotar(); todo(); (window.requestIdleCallback || setTimeout)(() => cargarLib().catch(() => {}));
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
window.e4k = { get P() { return P; }, get t() { return t; }, get sonando() { return sonando; }, exportar: o => exportar(P, medios, o) };
