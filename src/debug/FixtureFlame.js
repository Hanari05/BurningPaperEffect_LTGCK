import * as THREE from 'three';

/** Dấu nguồn lửa cho bản tích hợp TV4, hiển thị intensity của fixture trong không gian 3D. */
export class FixtureFlame {
  constructor({ scene, capacity }) {
    const geometry = new THREE.ConeGeometry(1, 1, 5);
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.78, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.capacity = capacity;
    this.transform = new THREE.Object3D();
    this.color = new THREE.Color();
    this.reset();
    scene.add(this.mesh);
  }

  step(dt, { simTime, sources, wind }) {
    const flames = sources.filter(source => source.fireIntensity > 0);
    const count = Math.min(flames.length, this.capacity);
    this.mesh.count = count;
    const { transform, color } = this;
    for (let index = 0; index < count; index++) {
      // Lấy mẫu đều theo thứ tự cellId để preset thấp vẫn phủ cả vùng đang cháy.
      const { cellId, position, fireIntensity, coverage, areaM2 } = flames[Math.floor(index * flames.length / count)];
      const sway = Math.sin(simTime * 19 + cellId * 2.4);
      const size = (0.006 + 0.02 * fireIntensity * coverage) * (1 + 0.26 * sway);
      const radius = Math.sqrt(areaM2) * 0.29;
      const air = wind.sample(position, simTime);
      transform.position.set(position.x, position.y + size * 0.5, position.z);
      transform.scale.set(radius, size, radius);
      transform.rotation.set(air.z * 2 + sway * 0.15, 0, -air.x * 2);
      transform.updateMatrix();
      this.mesh.setMatrixAt(index, transform.matrix);
      this.mesh.setColorAt(index, color.setHSL(0.035 + 0.045 * (sway + 1) * 0.5, 1, 0.52));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  sync() {}
  getStats() { return { alive: this.mesh.count, capacity: this.capacity, droppedBirths: 0 }; }
  reset() { this.mesh.count = 0; }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
