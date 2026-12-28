// Dibujo y exportación. La vista previa y el video final usan la misma función de dibujo.
// La librería de video pesa 750 KB: se carga aparte para que la app abra al instante.
let lib; export const cargarLib = () => lib ??= import('mediabunny').catch(e => { lib = null; throw new Error('No pude cargar el motor de video. Revisa tu internet e intenta de nuevo.'); });

export const FORMATOS = { '9:16': [9, 16, 'Reels y TikTok'], '1:1': [1, 1, 'Cuadrado'], '4:5': [4, 5, 'Publicación'], '16:9': [16, 9, 'YouTube'] };
export const FILTROS = { normal: ['Original', 'none'], vivo: ['Vivo', 'saturate(1.4) contrast(1.08)'], calido: ['Cálido', 'sepia(.28) saturate(1.3)'], frio: ['Frío', 'hue-rotate(-12deg) saturate(.9) brightness(1.05)'], cine: ['Cine', 'contrast(1.18) saturate(.82) brightness(.94)'], bn: ['Blanco y negro', 'grayscale(1) contrast(1.08)'] };
export const ESTILOS = { sombra: 'Sombra', caja: 'Con fondo', borde: 'Con borde' };
export const COLORES = ['#ffffff', '#ffc93c', '#ff6a55', '#5fd3a6', '#69b7ff', '#101010'];
export const durClip = c => (c.fin - c.ini) / c.vel;
export const tamano = (formato, lado) => { const [a, b] = FORMATOS[formato]; const par = n => Math.round(n / 2) * 2; return a <= b ? [lado, par(lado * b / a)] : [par(lado * a / b), lado]; };
export function inicios(P) { let t = 0; return P.clips.map(c => { const i = t; t += durClip(c); return i; }); }
export const total = P => P.clips.reduce((a, c) => a + durClip(c), 0);
export function enTiempo(P, t) { let a = 0; for (let i = 0; i < P.clips.length; i++) { const d = durClip(P.clips[i]); if (t < a + d - 1e-6 || i === P.clips.length - 1) return { i, clip: P.clips[i], local: Math.min(Math.max(0, t - a), d), inicio: a, dur: d }; a += d; } return null; }

const chico = document.createElement('canvas'), gChico = chico.getContext('2d');
export const FUENTE = '"Bricolage", system-ui, sans-serif';

export function lineas(ctx, txt, ancho) {
  const out = []; for (const parrafo of txt.split('\n')) { let l = ''; for (const p of parrafo.split(' ')) { const n = l ? l + ' ' + p : p; if (l && ctx.measureText(n).width > ancho) { out.push(l); l = p; } else l = n; } out.push(l); } return out;
}
/** Dibuja un texto y devuelve su caja, para poder tocarlo en la vista previa. */
export function dibujarTexto(ctx, W, H, x) {
  const px = Math.min(W, H) * x.tam / 100; ctx.save(); ctx.font = `800 ${px}px ${FUENTE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ls = lineas(ctx, x.txt, W * .88), alto = px * 1.14, w = Math.max(...ls.map(l => ctx.measureText(l).width), px), h = alto * ls.length, cx = x.x * W, cy = x.y * H, m = px * .32;
  if (x.estilo === 'caja') { ctx.fillStyle = x.color === '#101010' ? 'rgba(255,255,255,.94)' : 'rgba(12,14,16,.84)'; ctx.beginPath(); ctx.roundRect(cx - w / 2 - m, cy - h / 2 - m * .5, w + 2 * m, h + m, px * .22); ctx.fill(); }
  ls.forEach((l, i) => { const y = cy - h / 2 + alto * (i + .53);
    if (x.estilo === 'borde') { ctx.lineJoin = 'round'; ctx.lineWidth = px * .2; ctx.strokeStyle = x.color === '#101010' ? '#fff' : '#101010'; ctx.strokeText(l, cx, y); }
    if (x.estilo === 'sombra') { ctx.shadowColor = x.color === '#101010' ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.75)'; ctx.shadowBlur = px * .3; ctx.shadowOffsetY = px * .05; }
    ctx.fillStyle = x.color; ctx.fillText(l, cx, y); });
  ctx.restore(); return { x: cx - w / 2 - m, y: cy - h / 2 - m, w: w + 2 * m, h: h + 2 * m };
}
/** fuente = { w, h, pintar(ctx, x, y, w, h) } */
export function dibujar(ctx, W, H, P, t, fuente) {
  ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const e = enTiempo(P, t); if (!e) return [];
  const c = e.clip;
  if (fuente && fuente.w) {
    const f = FILTROS[c.filtro]?.[1] || 'none', k = c.encaje === 'entero' ? Math.min(W / fuente.w, H / fuente.h) : Math.max(W / fuente.w, H / fuente.h), w = fuente.w * k, h = fuente.h * k;
    if (c.encaje === 'entero' && (w < W - 2 || h < H - 2)) { // fondo desenfocado: se achica mucho y se estira
      chico.width = 24; chico.height = Math.max(2, Math.round(24 * H / W)); const q = Math.max(chico.width / fuente.w, chico.height / fuente.h);
      fuente.pintar(gChico, (chico.width - fuente.w * q) / 2, (chico.height - fuente.h * q) / 2, fuente.w * q, fuente.h * q);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(chico, 0, 0, W, H); ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(0, 0, W, H);
    }
    ctx.filter = f; fuente.pintar(ctx, (W - w) / 2, (H - h) / 2, w, h); ctx.filter = 'none';
  }
  const sig = P.clips[e.i + 1], F = Math.min(.35, e.dur / 2); let negro = 0;
  if (c.fundido) negro = Math.max(negro, 1 - e.local / F);
  if (sig?.fundido) negro = Math.max(negro, 1 - (e.dur - e.local) / F);
  if (negro > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, negro)})`; ctx.fillRect(0, 0, W, H); }
  const cajas = []; for (const x of P.textos) if (t >= x.ini - 1e-3 && t < x.ini + x.dur && x.txt.trim()) cajas.push({ id: x.id, ...dibujarTexto(ctx, W, H, x) });
  return cajas;
}

/** Lee un archivo y dice si se puede usar. */
export async function analizar(blob, nombre) {
  if (blob.type.startsWith('image/')) {
    let b; try { b = await createImageBitmap(blob); } catch { throw new Error(`No pude abrir la foto "${nombre}".`); }
    const k = Math.min(1, 160 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const r = { tipo: 'foto', w: b.width, h: b.height, dur: 60, audio: false, minis: [c.toDataURL('image/jpeg', .7)] }; b.close(); return r;
  }
  if (!('VideoDecoder' in window)) throw new Error('Este navegador no permite editar video. Abre la página en Chrome actualizado.');
  const { Input, ALL_FORMATS, BlobSource, CanvasSink } = await cargarLib();
  const inp = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    let v, a; try { v = await inp.getPrimaryVideoTrack(); a = await inp.getPrimaryAudioTrack(); } catch { throw new Error(`"${nombre}" no es un video, foto o audio que pueda leer.`); }
    const audio = a ? await a.canDecode().catch(() => false) : false;
    if (!v) { if (!audio) throw new Error(`"${nombre}" no tiene video ni sonido que pueda leer.`); return { tipo: 'audio', dur: await a.computeDuration(), audio: true, w: 0, h: 0, minis: [] }; }
    if (!await v.canDecode()) throw new Error(`Tu celular no puede leer el formato de "${nombre}" (${v.codec || 'desconocido'}). Graba en H.264 o "más compatible" en los ajustes de la cámara.`);
    const dur = await v.computeDuration(), n = Math.min(12, Math.max(2, Math.ceil(dur / 2))), minis = [];
    const s = new CanvasSink(v, { height: 96, poolSize: 1 });
    for await (const m of s.canvasesAtTimestamps(Array.from({ length: n }, (_, i) => (i + .3) * dur / n))) minis.push(m ? m.canvas.toDataURL('image/jpeg', .6) : minis.at(-1) || '');
    return { tipo: 'video', w: v.displayWidth, h: v.displayHeight, dur, audio: !!audio, minis };
  } finally { inp.dispose?.(); }
}

const HZ = 48000;
const abrirSon = async blob => { const { Input, ALL_FORMATS, BlobSource, AudioBufferSink } = await cargarLib(), inp = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }), a = await inp.getPrimaryAudioTrack(); if (!a || !await a.canDecode()) { inp.dispose?.(); return null; } return { sr: a.sampleRate, buffers: (i, f) => new AudioBufferSink(a).buffers(i, f), cerrar: () => inp.dispose?.() }; };
/** Sonido de un tramo como canales Float32 a 48 kHz. */
async function pcm(blob, ini, fin, parar) {
  const son = await abrirSon(blob); if (!son) return null;
  try {
    const sr = son.sr, n = Math.ceil((fin - ini) * sr), ch = [new Float32Array(n), new Float32Array(n)];
    for await (const { buffer: b, timestamp } of son.buffers(ini, fin)) {
      parar(); let d = Math.round((timestamp - ini) * sr), s = 0; if (d < 0) { s = -d; d = 0; }
      const largo = Math.min(b.length - s, n - d); if (largo <= 0) continue;
      for (const k of [0, 1]) ch[k].set(b.getChannelData(Math.min(k, b.numberOfChannels - 1)).subarray(s, s + largo), d);
    }
    if (sr === HZ) return ch;
    const oc = new OfflineAudioContext(2, Math.max(1, Math.ceil(n * HZ / sr)), HZ), buf = oc.createBuffer(2, n, sr); ch.forEach((x, k) => buf.copyToChannel(x, k));
    const q = oc.createBufferSource(); q.buffer = buf; q.connect(oc.destination); q.start(); const r = await oc.startRendering(); return [r.getChannelData(0), r.getChannelData(1)];
  } finally { son.cerrar(); }
}
/** Cambia la velocidad sin cambiar el tono (WSOLA). */
export function estirar(ch, vel) {
  if (vel === 1) return ch;
  const V = 1536, S = V / 2, B = 384, n = ch[0].length, out = Math.floor(n / vel), r = [new Float32Array(out + V), new Float32Array(out + V)], win = Float32Array.from({ length: V }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / V));
  let prev = 0; for (let o = 0, paso = 0; o < out; o += S, paso++) {
    const ideal = Math.round(o * vel); let mejor = Math.min(ideal, Math.max(0, n - V));
    if (paso) { let max = -Infinity; const ref = prev + S; for (let d = -B; d <= B; d += 8) { const p = ideal + d; if (p < 0 || p + V > n || ref + S > n) continue; let c = 0; for (let i = 0; i < S; i += 6) c += ch[0][p + i] * ch[0][ref + i]; if (c > max) { max = c; mejor = p; } } }
    for (const k of [0, 1]) for (let i = 0; i < V && mejor + i < n; i++) r[k][o + i] += ch[k][mejor + i] * (paso || i >= S ? win[i] : 1);
    prev = mejor;
  }
  return r.map(x => x.subarray(0, out));
}
async function mezclar(P, medios, dur, parar, avisar) {
  const n = Math.ceil(dur * HZ), L = new Float32Array(n), R = new Float32Array(n); let hay = false, t = 0;
  for (const c of P.clips) {
    const m = medios.get(c.media), d = durClip(c);
    if (c.tipo === 'video' && c.vol > 0 && m.audio) {
      const F0 = 240, o0 = Math.round(t * HZ), nn = Math.min(Math.round(d * HZ), n - o0);
      // Caso normal (48 kHz, sin cambio de velocidad): se suma directo, sin copiar el clip entero en memoria.
      const son = c.vel === 1 ? await abrirSon(m.blob) : null;
      if (son?.sr === HZ) { hay = true; try { for await (const { buffer: b, timestamp } of son.buffers(c.ini, c.fin)) { parar(); const a = b.getChannelData(0), z = b.getChannelData(Math.min(1, b.numberOfChannels - 1)), q = Math.round((timestamp - c.ini) * HZ); for (let i = Math.max(0, -q); i < b.length && q + i < nn; i++) { const g = c.vol * Math.min(1, (q + i) / F0, (nn - q - i) / F0); L[o0 + q + i] += a[i] * g; R[o0 + q + i] += z[i] * g; } } } finally { son.cerrar(); } t += d; avisar(); continue; }
      son?.cerrar();
      const x = await pcm(m.blob, c.ini, c.fin, parar); if (x) { hay = true; const e = estirar(x, c.vel), o = Math.round(t * HZ), F = 240, largo = Math.min(e[0].length, n - o, Math.round(d * HZ));
        for (let i = 0; i < largo; i++) { const g = c.vol * Math.min(1, i / F, (largo - i) / F); L[o + i] += e[0][i] * g; R[o + i] += e[1][i] * g; } }
    }
    t += d; avisar(); parar();
  }
  if (P.musica && P.musica.vol > 0) {
    const m = medios.get(P.musica.media), x = await pcm(m.blob, 0, Math.min(m.dur, dur + .1), parar);
    if (x && x[0].length) { hay = true; const q = x[0].length, S = Math.min(n, HZ * 1.2); for (let i = 0; i < n; i++) { const g = P.musica.vol * Math.min(1, (n - i) / S), k = i % q; L[i] += x[0][k] * g; R[i] += x[1][k] * g; } }
  }
  if (!hay) return null;
  for (const c of [L, R]) for (let i = 0; i < n; i++) { const v = c[i], a = Math.abs(v); if (a > .85) c[i] = Math.sign(v) * (.85 + .15 * Math.tanh((a - .85) / .15)); }
  return [L, R];
}

export class Cancelado extends Error {}
export async function exportar(P, medios, { lado = 1080, fps = 30, progreso = () => {}, senal = {} }) {
  const parar = () => { if (senal.cancelar) throw new Cancelado(); };
  const dur = total(P), [W, H] = tamano(P.formato, lado), bitrate = Math.round(({ 720: 5e6, 1080: 10e6, 2160: 34e6 })[lado] || 10e6);
  const { Input, ALL_FORMATS, BlobSource, VideoSampleSink, Output, Mp4OutputFormat, BufferTarget, StreamTarget, CanvasSource, AudioBufferSource, canEncodeVideo, canEncodeAudio } = await cargarLib();
  if (!('VideoEncoder' in window) || !await canEncodeVideo('avc', { width: W, height: H, bitrate })) throw new Error(lado > 720 ? `Tu celular no puede crear video en esa calidad. Prueba con ${lado > 1080 ? 'Full HD' : 'HD'}.` : 'Este navegador no puede crear videos. Usa Chrome actualizado.');
  await document.fonts.load(`800 40px ${FUENTE}`);
  progreso(0, 'Preparando el sonido');
  const son = await mezclar(P, medios, dur, parar, () => {});
  if (son && !await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: HZ, bitrate: 160000 })) { const { registerAacEncoder } = await import('../vendor/aac-encoder.min.js'); registerAacEncoder(); }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d', { alpha: false });
  // Los videos grandes se escriben al almacenamiento para no llenar la memoria del celular.
  let disco = null; if (dur * bitrate / 8 > 90e6) try { const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle('salida.mp4', { create: true }); disco = { h, w: await h.createWritable() }; } catch { disco = null; }
  const out = disco ? new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(disco.w, { chunked: true }) }) : new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const vs = new CanvasSource(cv, { codec: 'avc', bitrate, keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: fps });
  let as; if (son) { as = new AudioBufferSource({ codec: 'aac', bitrate: 160000 }); out.addAudioTrack(as); }
  const cuadros = Math.max(1, Math.round(dur * fps)), abiertos = []; let sIdx = 0;
  const sonidoHasta = async t => { while (son && sIdx < son[0].length && sIdx / HZ <= t) { const k = Math.min(HZ, son[0].length - sIdx), b = new AudioBuffer({ length: k, numberOfChannels: 2, sampleRate: HZ }); b.copyToChannel(son[0].subarray(sIdx, sIdx + k), 0); b.copyToChannel(son[1].subarray(sIdx, sIdx + k), 1); await as.add(b); sIdx += k; } };
  try {
    await out.start(); const ini = inicios(P); let f = 0;
    for (let i = 0; i < P.clips.length; i++) {
      const c = P.clips[i], m = medios.get(c.media), hasta = i === P.clips.length - 1 ? cuadros : Math.min(cuadros, Math.ceil((ini[i] + durClip(c)) * fps - 1e-6)), lista = [];
      for (let k = f; k < hasta; k++) lista.push(k); if (!lista.length) continue;
      const pasoF = async (k, fuente) => { parar(); await sonidoHasta(k / fps); dibujar(ctx, W, H, P, k / fps, fuente); await vs.add(k / fps, 1 / fps); progreso((k + 1) / cuadros, 'Creando el video'); };
      if (c.tipo === 'foto') { let b = await createImageBitmap(m.blob); const q = Math.max(W / b.width, H / b.height); if (q < .8) { const z = b; b = await createImageBitmap(z, { resizeWidth: Math.round(z.width * q), resizeHeight: Math.round(z.height * q), resizeQuality: 'high' }); z.close(); } try { for (const k of lista) await pasoF(k, { w: b.width, h: b.height, pintar: (g, ...a) => g.drawImage(b, ...a) }); } finally { b.close(); } }
      else {
        const inp = new Input({ source: new BlobSource(m.blob), formats: ALL_FORMATS }); abiertos.push(inp); const v = await inp.getPrimaryVideoTrack(), t0 = await v.getFirstTimestamp();
        const sink = new VideoSampleSink(v), ts = lista.map(k => Math.max(t0, Math.min(c.fin - 1e-3, c.ini + (k / fps - ini[i]) * c.vel))); let j = 0, ult = null;
        try { for await (const s of sink.samplesAtTimestamps(ts)) { if (s) { ult?.close(); ult = s; } await pasoF(lista[j++], ult && { w: ult.displayWidth, h: ult.displayHeight, pintar: (g, ...a) => ult.draw(g, ...a) }); } } finally { ult?.close(); }
      }
      f = hasta;
    }
    await sonidoHasta(Infinity); progreso(1, 'Guardando'); await out.finalize();
    if (disco) return new Blob([await disco.h.getFile()], { type: 'video/mp4' });
    return new Blob([out.target.buffer], { type: 'video/mp4' });
  } catch (e) { try { await out.cancel(); } catch {} throw e; } finally { abiertos.forEach(x => x.dispose?.()); }
}
