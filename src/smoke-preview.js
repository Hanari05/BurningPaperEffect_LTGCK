import * as THREE from 'three';
import { SmokeEffect } from './effects/SmokeEffect.js';
import { WindField } from './environment/WindField.js';
import { PaperSurface } from './scene/PaperSurface.js';

try {
  const canvas = document.querySelector('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101317');
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 3);
  camera.position.set(0.32, 0.23, 0.39);
  camera.lookAt(0, 0.09, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x584136, 2.2));

  const surfaceConfig = { id: 'preview-paper', length: 0.297, width: 0.21,
    height: 0.035, cols: 8, rows: 8 };
  const surface = new PaperSurface(surfaceConfig);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(surfaceConfig.length, surfaceConfig.width),
    new THREE.MeshStandardMaterial({ color: '#c9b9a0', side: THREE.DoubleSide }));
  paper.rotation.x = -Math.PI / 2;
  paper.position.y = surfaceConfig.height;
  scene.add(paper);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshStandardMaterial({ color: '#22272b' }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const cells = Array.from({ length: 64 }, (_, id) => {
    const x = id % 8;
    const z = Math.floor(id / 8);
    const active = (x === 3 || x === 4) && (z === 3 || z === 4);
    return { id, u: (x + 0.5) / 8, v: (z + 0.5) / 8, coverage: 1,
      phase: active ? 'flaming' : 'unburned', fireIntensity: active ? 1 : 0,
      smokeIntensity: active ? 0.4 : 0, glowIntensity: 0, emberIntensity: 0 };
  });
  const snapshot = { surface: surfaceConfig, cells, simTime: 0 };
  const requestedWind = Number(new URLSearchParams(location.search).get('wind') ?? 0);
  const initialWind = Number.isFinite(requestedWind) && requestedWind >= 0 && requestedWind <= 0.2
    ? requestedWind : 0;
  document.querySelector('#wind').value = String(initialWind);
  document.querySelector('#wind-value').textContent = initialWind.toFixed(2);
  const wind = new WindField({ speed: initialWind, angleDeg: 90, seed: 2026 });
  const smoke = new SmokeEffect({ scene, seed: 2026, capacity: 1024, parameters: {
    maxRatePerM2: 8000, opacity: 0.065, initialSize: 0.012,
    growthRate: 0.007, riseSpeed: 0.024, lifetimeMin: 4.5, lifetimeMax: 5.5,
  } });

  let burning = true;
  document.querySelector('#fire').addEventListener('click', event => {
    burning = !burning;
    for (const cell of cells) if (cell.smokeIntensity > 0) {
      cell.fireIntensity = burning ? 1 : 0;
      cell.phase = burning ? 'flaming' : 'smoldering';
    }
    event.target.textContent = burning ? 'Tắt lửa' : 'Bật lửa';
  });
  document.querySelector('#wind').addEventListener('input', event => {
    const speed = Number(event.target.value);
    wind.setSettings({ speed });
    document.querySelector('#wind-value').textContent = speed.toFixed(2);
  });

  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  let previous = null;
  function animate(timestamp) {
    const dt = previous === null ? 0 : Math.min((timestamp - previous) / 1000, 0.05);
    previous = timestamp;
    if (dt > 0) {
      snapshot.simTime += dt;
      smoke.step(dt, { simTime: snapshot.simTime, snapshot,
        sources: surface.createSources(snapshot), wind });
    }
    smoke.sync(0);
    renderer.render(scene, camera);
    document.querySelector('#stats').textContent = `Khói đang bay: ${smoke.getStats().alive}`;
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
} catch (error) {
  const output = document.querySelector('#error');
  output.hidden = false;
  output.textContent = `Không mở được cảnh WebGL: ${error.message}`;
  console.error(error);
}
