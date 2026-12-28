// Crea el video de una historia: node motor/crear.mjs caleuche [--4k] [--solo-proyecto]
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { componer, planificar } from '../compartido/componer.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2);
const nombre = basename(args.find(a => !a.startsWith('--')) || 'caleuche', '.json'), k4 = args.includes('--4k');
const falla = m => { console.error('\n✗ ' + m); process.exit(1); };
if (!/^[a-z0-9-]+$/.test(nombre)) falla(`"${nombre}" no es un nombre válido: usa minúsculas, números y guiones.`);
const archivo = join(raiz, 'historias', nombre + '.json');
if (!existsSync(archivo)) falla(`No existe historias/${nombre}.json`);
let h; try { h = JSON.parse(readFileSync(archivo, 'utf8')); } catch (e) { falla(`historias/${nombre}.json está mal escrito: ${e.message}`); }
if (!h.escenas?.length) falla('La historia no tiene escenas.');
const correr = (c, a, o = {}) => execFileSync(c, a, { stdio: 'inherit', cwd: raiz, env: { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1' }, ...o });
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const modelo = join(raiz, '.cache', 'es_ES-davefx-medium.onnx');
if (!existsSync(modelo)) {
  console.log('Descargando la voz (solo la primera vez)...'); mkdirSync(join(raiz, '.cache'), { recursive: true });
  const n = 'vits-piper-es_ES-davefx-medium';
  correr('curl', ['-fsSL', '--retry', '3', '-o', `.cache/${n}.tar.bz2`, `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${n}.tar.bz2`]);
  correr('tar', ['-xjf', `.cache/${n}.tar.bz2`, '-C', '.cache']);
  for (const s of ['.onnx.json', '.onnx']) cpSync(join(raiz, '.cache', n, 'es_ES-davefx-medium' + s), join(raiz, '.cache', 'es_ES-davefx-medium' + s));
}
const p = join(raiz, 'proyectos', nombre); rmSync(p, { recursive: true, force: true }); mkdirSync(join(p, 'audio'), { recursive: true });
console.log(`\n1/3 Voz y música de "${h.titulo}"`);
correr(py, ['motor/voz.py', archivo, join(p, 'audio')]);
const voces = JSON.parse(readFileSync(join(p, 'audio', 'voces.json'))), plan = planificar(h, voces);
correr(py, ['motor/voz.py', archivo, join(p, 'audio'), String(plan.total)]);
cpSync(join(raiz, 'vendor'), join(p, 'vendor'), { recursive: true });
for (const e of h.escenas) if (e.medio) {
  if (e.medio.includes('..') || !e.medio.startsWith('medios/')) falla(`El archivo "${e.medio}" debe estar en la carpeta medios/`);
  if (!existsSync(join(raiz, e.medio))) falla(`No encuentro ${e.medio}`);
  mkdirSync(dirname(join(p, e.medio)), { recursive: true }); cpSync(join(raiz, e.medio), join(p, e.medio));
}
console.log(`2/3 Escenas (${plan.total} s)`);
writeFileSync(join(p, 'index.html'), componer(h, { voces, audio: { voces: voces.map((v, i) => v ? `audio/voz${i}.wav` : null), musica: 'audio/musica.wav' } }));
writeFileSync(join(p, 'hyperframes.json'), JSON.stringify({ $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json' }, null, 2));
if (args.includes('--solo-proyecto')) { console.log('Proyecto listo en proyectos/' + nombre); process.exit(); }
mkdirSync(join(raiz, 'videos'), { recursive: true });
const salida = join(raiz, 'videos', `${nombre}${k4 ? '-4k' : ''}.mp4`);
console.log(`3/3 Video ${k4 ? '4K (2160x3840)' : 'Full HD (1080x1920)'}`);
correr(process.execPath, [join(raiz, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), 'render', p, '-o', salida, '-f', '30', '--resolution', k4 ? 'portrait-4k' : 'portrait', '--crf', '18', '--quiet']);
console.log(`\n✓ videos/${basename(salida)} (${(statSync(salida).size / 1e6).toFixed(1)} MB)`);
