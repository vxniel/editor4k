import test from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs';
import { CIELOS, FONDOS, MOTIVOS, CLIMAS, CAMARAS } from '../compartido/arte.js'; import { componer, planificar, subtitulos } from '../compartido/componer.js';
const dir = new URL('../historias/', import.meta.url);
for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) test(f, () => {
  const h = JSON.parse(readFileSync(new URL(f, dir))); assert.equal(h.id + '.json', f);
  for (const e of h.escenas) for (const [k, t] of [['cielo', CIELOS], ['fondo', FONDOS], ['motivo', MOTIVOS], ['clima', CLIMAS], ['camara', CAMARAS]]) assert.ok(e[k] in t, `${k}: ${e[k]}`);
  const p = planificar(h); p.escenas.forEach((e, i) => { assert.ok(e.vozInicio + e.vozDur <= e.inicio + e.dur); if (i) assert.ok(Math.abs(e.inicio - p.escenas[i - 1].inicio - p.escenas[i - 1].dur) < .02); });
  assert.ok(!componer(h).includes('undefined'));
});
test('los subtítulos conservan todo el texto', () => { const t = 'Hola, esto es una prueba larga de subtítulos.'; assert.equal(subtitulos(t, 0, 3).flatMap(g => g.palabras.map(p => p.p)).join(' '), t); });
test('el texto no puede inyectar código', () => { assert.ok(!componer({ titulo: 'x', final: '<script>1', escenas: [{ voz: '<img onerror=1>' }] }).includes('<img onerror')); });
