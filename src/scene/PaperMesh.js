import * as THREE from 'three';

/** TV4: mesh phẳng, UV logic theo +X/+Z, không dùng UV ngầm của PlaneGeometry. */
export function createPaperMesh(surface, material) {
  const { length: l, width: w, height: h } = surface;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -l / 2, h, -w / 2, l / 2, h, -w / 2, l / 2, h, w / 2, -l / 2, h, w / 2,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}
