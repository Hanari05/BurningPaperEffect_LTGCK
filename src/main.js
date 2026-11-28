import * as THREE from 'three';
import './styles.css';
import snapshot from '../docs/fixtures/snapshot.v1.json';
import { assertSnapshot } from './shared/assertSnapshot.js';
import { LogSurface } from './scene/LogSurface.js';

// Trang này chỉ kiểm tra fixture và phép ánh xạ; TV4 thay bằng SceneController khi tích hợp.
try {
  assertSnapshot(snapshot);
  const surface = new LogSurface(snapshot.surface);
  const canvas = document.querySelector('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101317');
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30);
  camera.position.set(2.6, 2.8, 3.5);
  camera.lookAt(0, 0.25, 0);
  scene.add(new THREE.HemisphereLight(0xdbe6ff, 0x39291e, 2));
  const light = new THREE.DirectionalLight(0xffd8ac, 3);
  light.position.set(-2, 4, 2);
  scene.add(light);
  const { length, width, topY, cols, rows } = snapshot.surface;
  const wood = new THREE.Mesh(new THREE.BoxGeometry(length, topY, width),
    new THREE.MeshStandardMaterial({ color: '#795036', roughness: 0.95 }));
  wood.position.y = topY / 2;
  scene.add(wood);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12),
    new THREE.MeshStandardMaterial({ color: '#20262b', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.005;
  scene.add(ground);
  const tiles = new THREE.InstancedMesh(new THREE.PlaneGeometry(length / cols * 0.95,
    width / rows * 0.95), new THREE.MeshBasicMaterial(), snapshot.cells.length);
  const matrix = new THREE.Matrix4();
  snapshot.cells.forEach((cell, index) => {
    const position = surface.toWorld(cell.u, cell.v);
    matrix.makeRotationX(-Math.PI / 2);
    matrix.setPosition(position.x, position.y + 0.003, position.z);
    tiles.setMatrixAt(index, matrix);
  });
  scene.add(tiles);
  const low = new THREE.Color('#20394c');
  const high = new THREE.Color('#ff9a42');
  function draw() { renderer.render(scene, camera); }
  function colorTiles(field) {
    snapshot.cells.forEach((cell, index) => tiles.setColorAt(index, low.clone().lerp(high, cell[field])));
    tiles.instanceColor.needsUpdate = true;
    draw();
  }
  function resize() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.querySelector('#field').addEventListener('change', event => colorTiles(event.target.value));
  const raycaster = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', event => {
    const rect = canvas.getBoundingClientRect();
    const mouse = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObject(wood)[0];
    const uv = hit && surface.worldToUV(hit.point);
    document.querySelector('#selection').textContent = uv
      ? `u = ${uv.u.toFixed(3)} · v = ${uv.v.toFixed(3)} · cellId = ${surface.cellIdAt(uv.u, uv.v)}. Đây là phép chọn thử, chưa châm lửa.`
      : 'Hãy chọn trên mặt trên của khúc gỗ.';
  });
  colorTiles('heat');
  resize();
} catch (error) {
  const message = document.querySelector('#error');
  message.hidden = false;
  message.textContent = `Không mở được cảnh: ${error.message}. Hãy kiểm tra WebGL và dữ liệu mẫu.`;
  console.error(error);
}
