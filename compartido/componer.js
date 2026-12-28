// Convierte una historia (JSON) en una composición de HyperFrames.
// La usan el editor web (vista previa) y el motor (video final): lo que ves es lo que sale.
import { CIELOS, FONDOS, MOTIVOS, halo } from './arte.js';
const esc = t => String(t ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const r2 = n => Math.round(n * 100) / 100;
const CRUCE = 0.5;

/** Segundos aproximados que tarda el locutor en decir un texto. */
export const segundosVoz = t => { const s = String(t || '').trim(); return s ? r2(s.length / 14.5 + (s.match(/[.,:;?!]/g) || []).length * 0.18 + 0.2) : 0; };

/** Tiempos de cada escena. `voces` trae la duración real del audio cuando existe. */
export function planificar(h, voces = []) {
  let t = 0;
  const escenas = h.escenas.map((e, i) => {
    const voz = voces[i] ?? segundosVoz(e.voz), ultima = i === h.escenas.length - 1;
    const dur = r2(Math.max(e.segundos || 4, voz + 1.2) + (ultima && h.final ? 2 : 0));
    const p = { inicio: r2(t), dur, vozInicio: r2(t + 0.6), vozDur: voz }; t += dur; return p;
  });
  return { escenas, total: r2(t) };
}

/** Subtítulos en grupos cortos, repartidos según el largo de cada palabra. */
export function subtitulos(texto, inicio, dur) {
  const ps = String(texto || '').trim().split(/\s+/).filter(Boolean); if (!ps.length) return [];
  const peso = p => p.length + 1.5 + (/[.,:;?!]$/.test(p) ? 4 : 0), total = ps.reduce((a, p) => a + peso(p), 0);
  const g = []; let act = [], t = inicio, t0 = inicio;
  ps.forEach((p, i) => { const d = dur * peso(p) / total; act.push({ p, t: r2(t) }); t += d;
    const largo = act.reduce((a, x) => a + x.p.length + 1, 0);
    if (act.length >= 4 || largo > 17 || /[.,:;?!]$/.test(p) || i === ps.length - 1) { g.push({ inicio: r2(t0), fin: r2(t), palabras: act }); act = []; t0 = t; } });
  return g;
}

export function componer(h, { voces = [], audio = null, base = '', vista = false } = {}) {
  const plan = planificar(h, voces), n = h.escenas.length;
  const secciones = h.escenas.map((e, i) => {
    const p = plan.escenas[i], c = CIELOS[e.cielo] || CIELOS.noche, dur = r2(p.dur + (i < n - 1 ? CRUCE : 0));
    let cont;
    if (e.medio) {
      const src = esc(base + e.medio);
      cont = /\.(mp4|webm|mov)$/i.test(e.medio)
        ? `<video id="medio${i}" class="medio clip" src="${src}" data-start="${p.inicio}" data-duration="${dur}" muted playsinline></video>`
        : `<img class="medio" src="${src}" alt="">`;
    } else {
      const [lejos, medio, frente] = (FONDOS[e.fondo] || FONDOS.mar).f(c), escala = Number(e.escala) || 1, y = Number(e.y) || (e.motivo === 'volcan' && e.fondo !== 'mar' ? 1680 : e.fondo === 'mar' ? 1440 : e.fondo === 'colina' ? 1440 : 1600);
      const cy = c.astro !== 'luna' ? 980 : i === n - 1 && h.final ? 960 : 580;
      const astro = c.astro && !['sala', 'bodega'].includes(e.fondo) ? `<circle cx="790" cy="${cy}" r="300" fill="url(#halo-${c.id})"/><circle cx="790" cy="${cy}" r="${c.astro === 'luna' ? 88 : 130}" fill="${c.astro === 'luna' ? '#f3f0e2' : c.luz}"/>` : '';
      const svg = (cls, x) => `<svg class="capa ${cls}" viewBox="0 0 1080 1920" overflow="visible" aria-hidden="true">${halo(c)}${x}</svg>`;
      cont = `<div class="cielo" style="background:linear-gradient(180deg,${c.a} 0%,${c.b} 46%,${c.c} 78%)"></div>${svg('c0', astro)}${svg('c1', lejos)}${svg('c2', medio)}${svg('c3', `<g transform="translate(${Number(e.x) || 540} ${y}) scale(${escala})">${(MOTIVOS[e.motivo] || MOTIVOS.ninguno).f(c)}</g>`)}${svg('c4', frente)}`;
    }
    return `<section id="esc${i}" class="escena clip" data-start="${p.inicio}" data-duration="${dur}" data-track-index="${i % 2}" style="z-index:${i + 1}">${cont}<div class="vineta"></div></section>`;
  }).join('\n');
  const subs = h.escenas.flatMap((e, i) => subtitulos(e.voz, plan.escenas[i].vozInicio, plan.escenas[i].vozDur));
  const subsHtml = h.subtitulos === false ? '' : subs.map((s, i) => `<div id="sub${i}" class="sub clip" data-start="${s.inicio}" data-duration="${r2(s.fin - s.inicio)}" data-track-index="3" data-track-kind="captions"><p>${s.palabras.map((w, k) => `<span id="s${i}w${k}">${esc(w.p)}</span>`).join(' ')}</p></div>`).join('\n');
  const ult = plan.escenas[n - 1], finIni = r2(plan.total - 2.6);
  const finHtml = h.final ? `<div id="final" class="clip" data-start="${finIni}" data-duration="2.6" data-track-index="4"><p>${esc(h.final)}</p></div>` : '';
  const audioHtml = audio ? h.escenas.map((e, i) => audio.voces[i] ? `<audio id="voz${i}" src="${audio.voces[i]}" data-start="${plan.escenas[i].vozInicio}" data-duration="${plan.escenas[i].vozDur}" data-track-index="5" data-volume="1"></audio>` : '').join('\n') + (audio.musica ? `\n<audio id="musica" src="${audio.musica}" data-start="0" data-duration="${plan.total}" data-track-index="6" data-volume="0.34" data-fade-in="0.4" data-fade-out="1.2"></audio>` : '') : '';
  const datos = { n, cruce: CRUCE, total: plan.total, esc: plan.escenas.map((p, i) => ({ i: p.inicio, d: p.dur, cam: h.escenas[i].camara || 'acercar', clima: h.escenas[i].clima || 'nada', haz: h.escenas[i].motivo === 'faro' })), subs: h.subtitulos === false ? [] : subs.map(s => ({ i: s.inicio, w: s.palabras.map(w => w.t) })), fin: h.final ? finIni : null };
  return `<!doctype html>
<html lang="es" data-resolution="portrait">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<title>${esc(h.titulo)}</title>
<script src="${base}vendor/gsap.min.js"></script>
<style>
@font-face{font-family:"Bricolage Grotesque";src:url("${base}vendor/bricolage.woff2") format("woff2");font-weight:200 800;font-display:block}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;background:#050608}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:"Bricolage Grotesque",sans-serif}
.escena,.cielo,.vineta,.medio{position:absolute;inset:0;width:100%;height:100%}
.escena{overflow:hidden}.medio{object-fit:cover}
.capa{position:absolute;left:0;top:-240px;width:1080px;height:1920px;overflow:visible}
.vineta{background:radial-gradient(ellipse at 50% 46%,transparent 48%,rgba(0,0,0,.55) 100%)}
#clima{position:absolute;inset:0;width:1080px;height:1920px;z-index:40}
.sub{position:absolute;left:90px;right:90px;top:1290px;height:220px;z-index:50;display:flex;align-items:center;justify-content:center;text-align:center}
.sub p{font-size:86px;line-height:1.06;font-weight:800;letter-spacing:-.02em;color:#fff;text-wrap:balance;text-shadow:0 4px 0 rgba(0,0,0,.55),0 0 34px rgba(0,0,0,.75)}
.sub span{display:inline-block}
#final{position:absolute;left:150px;right:150px;top:220px;height:260px;z-index:51;display:flex;align-items:center;justify-content:center;text-align:center}
#final p{font-size:78px;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:#fff4d6;text-wrap:balance;text-shadow:0 0 40px rgba(0,0,0,.8)}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${plan.total}" data-width="1080" data-height="1920">
${secciones}
<canvas id="clima" width="1080" height="1920"></canvas>
${subsHtml}
${finHtml}
${audioHtml}
</div>
<script>
(function(){
const D=${JSON.stringify(datos).replace(/</g, '\\u003c')};
const tl=gsap.timeline({paused:true,onUpdate:function(){clima(tl.time())}});
const CAM={acercar:[1,1.14,0,0],alejar:[1.16,1.02,0,0],derecha:[1.1,1.1,46,-46],izquierda:[1.1,1.1,-46,46],subir:[1.1,1.1,0,0,-50,50],bajar:[1.1,1.1,0,0,60,-40]};
D.esc.forEach(function(e,i){
  const s="#esc"+i,d=e.d+(i<D.n-1?D.cruce:0),c=CAM[e.cam]||CAM.acercar;
  if(i>0)tl.fromTo(s,{opacity:0},{opacity:1,duration:D.cruce,ease:"power1.inOut"},e.i);
  [[".c0",.25],[".c1",.45],[".c2",.75],[".c3",1.1],[".c4",1.7],[".medio",.5]].forEach(function(k){
    const el=document.querySelector(s+" "+k[0]);if(!el)return;const f=k[1];
    tl.fromTo(el,{scale:1+(c[0]-1)*f,x:c[2]*f,y:(c[4]||0)*f,transformOrigin:"50% 70%"},{scale:1+(c[1]-1)*f,x:c[3]*f,y:(c[5]||0)*f,duration:d,ease:"sine.inOut"},e.i);
  });
  if(e.haz)tl.fromTo(s+" .haz",{rotation:-9,svgOrigin:"0 -780"},{rotation:9,svgOrigin:"0 -780",duration:d,ease:"sine.inOut"},e.i);
});
D.subs.forEach(function(s,i){
  tl.fromTo("#sub"+i+" p",{y:26,scale:.94},{y:0,scale:1,duration:.22,ease:"back.out(2)"},s.i);
  s.w.forEach(function(t,k){tl.fromTo("#s"+i+"w"+k,{color:"#ffffff"},{color:"#ffc93c",duration:.08},t)});
});
if(D.fin!==null)tl.fromTo("#final p",{opacity:0,y:24},{opacity:1,y:0,duration:.6,ease:"power2.out"},D.fin);
tl.set({},{},D.total);
const cv=document.getElementById("clima"),g=cv.getContext("2d");
function az(n){const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x)}
function clima(t){
  g.clearRect(0,0,1080,1920);
  D.esc.forEach(function(e,i){
    const fin=e.i+e.d+(i<D.n-1?D.cruce:0);if(t<e.i||t>fin||e.clima==="nada")return;
    let a=1;if(i>0)a=Math.min(a,(t-e.i)/D.cruce);if(i<D.n-1)a=Math.min(a,(fin-t)/D.cruce);a=Math.max(0,a);
    if(e.clima==="lluvia"){g.strokeStyle="rgba(200,222,240,"+.4*a+")";for(let k=0;k<150;k++){const z=.5+az(k),x=az(k+9)*1300-100,y=(az(k+5)*2100+t*1900*z)%2100-100;g.lineWidth=1.5+z;g.beginPath();g.moveTo(x-y*.08,y);g.lineTo(x-y*.08-7*z,y+80*z);g.stroke()}}
    else if(e.clima==="niebla"){for(let k=0;k<9;k++){const x=(az(k)*1700+t*(24+30*az(k+3)))%1700-300,y=1050+az(k+7)*620,r=300+az(k+2)*260,G=g.createRadialGradient(x,y,0,x,y,r);G.addColorStop(0,"rgba(205,220,235,"+.17*a+")");G.addColorStop(1,"rgba(205,220,235,0)");g.fillStyle=G;g.fillRect(x-r,y-r,2*r,2*r)}}
    else{const T={nieve:[130,120,"255,255,255",5],petalos:[46,150,"255,178,200",11],ceniza:[120,90,"255,170,110",4],polvo:[70,-34,"255,216,150",4]}[e.clima];if(!T)return;
      for(let k=0;k<T[0];k++){const z=.5+az(k),x=(az(k+9)*1300+Math.sin(t*1.1+k)*36+t*26*z)%1200-60,y=((az(k+5)*2000+t*T[1]*z)%2000+2000)%2000-40;g.fillStyle="rgba("+T[2]+","+(.35+.5*az(k+1))*a+")";g.beginPath();if(e.clima==="petalos")g.ellipse(x,y,T[3]*z*1.3,T[3]*z*Math.abs(Math.sin(t*2+k)),k+t,0,6.3);else g.arc(x,y,T[3]*z,0,6.3);g.fill()}}
  });
}
window.__timelines=window.__timelines||{};window.__timelines["main"]=tl;tl.seek(0);clima(0);
${vista ? `const tam=function(){const r=document.getElementById("root");r.style.transformOrigin="0 0";document.body.style.cssText="width:100%;height:100%";document.documentElement.style.cssText="width:100%;height:100%";r.style.transform="scale("+document.documentElement.clientWidth/1080+")"};tam();addEventListener("resize",tam);
const ver=function(t){document.querySelectorAll(".clip[data-start]").forEach(function(e){const a=+e.dataset.start,b=a+ +e.dataset.duration;e.style.visibility=t>=a-.001&&t<b?"visible":"hidden"})};
let toca=false,t0=0,b0=0,ya=0;const ir=function(t){ya=Math.max(0,Math.min(D.total,t));tl.seek(ya,false);clima(ya);ver(ya);parent.postMessage({e4k:"tiempo",t:ya,total:D.total,toca:toca},"*")};
addEventListener("message",function(m){if(m.source!==parent)return;const d=m.data||{};if(d.e4k==="ir"){toca=false;ir(d.t)}if(d.e4k==="tocar"){if(ya>=D.total-.05)ya=0;toca=true;t0=performance.now();b0=ya;requestAnimationFrame(paso)}if(d.e4k==="pausa"){toca=false;ir(ya)}});
function paso(){if(!toca)return;const t=b0+(performance.now()-t0)/1000;if(t>=D.total)toca=false;ir(t);if(toca)requestAnimationFrame(paso)}
ir(0);parent.postMessage({e4k:"lista",total:D.total},"*");` : ''}
})();
</script>
</body>
</html>`;
}
