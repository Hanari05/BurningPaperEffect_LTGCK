import { AshEffect } from '../effects/AshEffect.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PaperMaterial } from '../effects/PaperMaterial.js';
import { CurvedPaper } from './CurvedPaper.js';

export function createScene(canvas, snapshot) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#12181f');
  scene.fog = new THREE.Fog('#12181f', 0.7, 1.35);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.001, 5);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, snapshot.surface.height, 0);
  orbit.enablePan = false;
  orbit.minDistance = 0.25;
  orbit.maxDistance = 0.9;
  orbit.maxPolarAngle = Math.PI;

  const gl = renderer.getContext();
  const paperMaterial = new PaperMaterial(snapshot, gl.getParameter(gl.SAMPLES) > 1);
  const surface = new CurvedPaper(snapshot.surface);
  const paper = surface.buildMesh(paperMaterial.material);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3, 3),
    new THREE.MeshStandardMaterial({ color: '#161e25', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  const ash = new AshEffect({scene,snapshot,groundY:ground.position.y});
  const grid = new THREE.GridHelper(1.2, 24, '#454d57', '#2b343e');
  scene.add(paper, ground, grid, new THREE.HemisphereLight(0xdbe6ff, 0x39291e, 1.6));

  let gridEnabled = true;
  let pixelRatioLimit = 1;
  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioLimit));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.zoom = Math.min(1, camera.aspect / 1.26);
    camera.updateProjectionMatrix();
  }

  function setCameraView(view) {
    if (view === 'top') camera.position.set(0, 0.54, 0.0001);
    else if (view === 'below') camera.position.set(0.15,-0.31,0.35);
    else if (view === 'side') camera.position.set(0.04,0.087,0.407);
    else camera.position.set(0.155, 0.308, 0.36);
    orbit.update();
    camera.updateMatrixWorld();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  setCameraView('angled');
  resize();
  return {
    scene, renderer, camera, paperMaterial, paper, surface, setCameraView, ash,
    showGrid(visible) { gridEnabled = visible; },
    setPixelRatioLimit(limit) { pixelRatioLimit = limit; resize(); },
    render() {
      ground.visible = camera.position.y > snapshot.surface.height + .012;
      grid.visible = gridEnabled && ground.visible;
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      ash.dispose();
      orbit.dispose();
      paper.geometry.dispose();
      paperMaterial.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      grid.dispose();
      renderer.dispose();
    },
  };
}
