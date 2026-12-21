// Run from the project root with Node.js 24. Excludes drawing, uploads and the DOM.
import { register } from 'node:module';
import { Scene } from 'three';
import { WindField } from '../src/environment/WindField.js';
import { CombustionModel } from '../src/simulation/CombustionModel.js';
import { CurvedPaper } from '../src/scene/CurvedPaper.js';
import { QUALITY_PRESETS } from '../src/config/qualityPresets.js';

register('../tests/helpers/glsl-loader.mjs', import.meta.url);
const { createParticleEffects } = await import('../src/core/createParticleEffects.js');
const cases = {
  A: [{ u: 0.5, v: 0.5, power: 0.1, duration: 0.1 }],
  B: [{ u: 0.5, v: 0.5 }],
  C: [{ u: 0.259, v: 0.832 }],
  D: [{ u: 0.3, v: 0.5 }, { u: 0.7, v: 0.5 }],
};

function measure(name, speed, angleDeg = 0, gustStrength = 0) {
  const seed = 2026;
  const wind = new WindField({ seed, speed, angleDeg, gustStrength });
  const model = new CombustionModel({ seed, parameters: { maskSubdivision: 8 } });
  const snapshot = model.getSnapshot();
  const surface = new CurvedPaper(snapshot.surface);
  const effects = Object.values(createParticleEffects(new Scene(), QUALITY_PRESETS.balanced, seed));
  for (const request of cases[name]) model.ignite(request);
  const peaks = effects.map(() => 0);
  let ms = 0, flame, hole, quiet, end;
  for (let step = 1; step <= 1800; step++) {
    const start = performance.now();
    model.step(1 / 60);
    const sources = surface.createSources(snapshot);
    const context = { simTime: snapshot.simTime, snapshot, sources, wind, surface };
    for (const effect of effects) effect.step(1 / 60, context);
    ms += performance.now() - start;

    const alive = effects.map(effect => effect.getStats().alive);
    alive.forEach((count, i) => { peaks[i] = Math.max(peaks[i], count); });
    if (!flame && sources.some(source => source.fireIntensity > 0)) flame = step;
    if (!hole && snapshot.cells.some(cell => cell.phase === 'gone')) hole = step;
    if (!model.hasPendingActivity()) {
      quiet ??= step;
      if (!alive.some(Boolean)) { end = step; break; }
    }
  }
  const drops = effects.map(effect => effect.getStats().droppedBirths);
  effects.forEach(effect => effect.dispose());
  model.dispose();
  if (!end) throw new Error('Still active at 30 s for ' + name);
  const seconds = step => step ? (step / 60).toFixed(2) : '—';
  return { name, speed, flame: seconds(flame), hole: seconds(hole), quiet: seconds(quiet),
    end: seconds(end), peaks: peaks.join('/'), drops: drops.join('/'), ms: (ms / end).toFixed(2) };
}

console.table([measure('A', 0), measure('B', 0), measure('C', 0),
  measure('C', 0.24, 99, 0.25), measure('D', 0), measure('B', 0.05)]);
