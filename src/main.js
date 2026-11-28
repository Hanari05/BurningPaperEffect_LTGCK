import * as THREE from 'three';
import './styles.css';
import snapshot from '../docs/fixtures/paper-snapshot.v2.json';
import { assertSnapshot } from './shared/assertSnapshot.js';
import { PaperSurface } from './scene/PaperSurface.js';
import { PaperMask } from './scene/PaperMask.js';
import { createPaperMesh } from './scene/PaperMesh.js';
import { PaperMaterial } from './effects/PaperMaterial.js';

// Preview dữ liệu tĩnh. TV4 thay bằng SceneController khi các mô-đun sẵn sàng.
try {
  assertSnapshot(snapshot);
  const surface = new PaperSurface(snapshot.surface);
  const mask = new PaperMask(snapshot);
  const canvas = document.querySelector('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101317');
  const camera = new THREE.PerspectiveCamera(38, 1, 0.001, 5);
  camera.position.set(0.20, 0.40, 0.31);
  camera.lookAt(0, snapshot.surface.height, 0);
  scene.add(new THREE.HemisphereLight(0xdbe6ff, 0x39291e, 2));
  const paperMaterial = new PaperMaterial(snapshot);
  const paper = createPaperMesh(snapshot.surface, paperMaterial.material);
  scene.add(paper);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshStandardMaterial({ color: '#171d23', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  scene.add(ground);
  const grid = new THREE.GridHelper(1, 20, '#3a4148', '#242c33');
  scene.add(grid);
  function draw() { renderer.render(scene, camera); }
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix(); draw();
  }
  new ResizeObserver(resize).observe(canvas);
  document.querySelector('#field').addEventListener('change', event => {
    paperMaterial.setDebugMode(event.target.value); draw();
  });
  const raycaster = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', event => {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1), camera);
    // Raycast vẫn trúng hình học nền ở lỗ thủng; phải kiểm tra mask CPU.
    const hit = raycaster.intersectObject(paper)[0];
    const uv = hit && surface.worldToUV(hit.point);
    let message = 'Hãy chọn bên trong tờ giấy.';
    if (uv) {
      const picked = mask.sample(uv.u, uv.v);
      const detail = !picked.present ? 'Lỗ thủng: không thể châm lửa.'
        : picked.ignitable ? 'Còn vật liệu có thể cháy; đây mới là phép chọn thử.'
        : 'Còn tro/vật liệu trơ: không thể châm lửa.';
      message = `Ô ${picked.cellId} · ${picked.phase} · u=${uv.u.toFixed(3)}, v=${uv.v.toFixed(3)}. ${detail}`;
    }
    document.querySelector('#selection').textContent = message;
  });
  resize();
} catch (error) {
  const message = document.querySelector('#error');
  message.hidden = false;
  message.textContent = `Không mở được cảnh: ${error.message}. Hãy kiểm tra WebGL và fixture.`;
  console.error(error);
}
