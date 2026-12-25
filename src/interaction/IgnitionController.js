import { Raycaster, Vector2 } from 'three';
import { DEFAULT_IGNITION } from '../config/combustionParameters.js';

const clickTolerance = 5;

export class IgnitionController {
  constructor({ canvas, camera, paper, mask, enqueue, onSelection, isResetPending = () => false, signal }) {
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    let pointer;

    canvas.addEventListener('pointerdown', event => {
      pointer = event.isPrimary && event.button === 0 && !pointer
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
    }, { signal });
    const moved = event => Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > clickTolerance;
    canvas.addEventListener('pointermove', event => {
      if (pointer?.id === event.pointerId && moved(event)) pointer = undefined;
    }, { signal });
    canvas.addEventListener('pointercancel', () => { pointer = undefined; }, { signal });
    canvas.addEventListener('pointerup', event => {
      if (pointer?.id !== event.pointerId) return;
      const dragged = moved(event);
      pointer = undefined;
      if (dragged) return;

      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
      ndc.set(2 * x - 1, 1 - 2 * y);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(paper);
      const visible = isResetPending() ? hits[0] : hits.find(({ uv }) => mask.sample(
        Math.max(0, Math.min(1, uv.x)), Math.max(0, Math.min(1, uv.y))
      ).present);
      this.selectUV((visible ?? hits[0])?.uv);
    }, { signal });

    this.mask = mask;
    this.isResetPending = isResetPending;
    this.enqueue = enqueue;
    this.onSelection = onSelection;
  }

  selectUV(uv) {
    if (!uv) { this.onSelection({ reason: 'outside' }); return; }
    // Lấy UV nội suy từ đúng tam giác mà GPU vẽ, kể cả tại mép và mặt dưới.
    const u = Math.max(0, Math.min(1, uv.x));
    const v = Math.max(0, Math.min(1, uv.y));
    // Trước khung hình kế tiếp, mask vẫn thuộc lượt cũ. Model sẽ xét UV sau reset.
    if (this.isResetPending()) {
      this.enqueue({ type: 'ignite', payload: { u, v, ...DEFAULT_IGNITION } });
      return;
    }
    const cell = this.mask.sample(u, v);
    const reason = !cell.present ? 'hole' : cell.ignitable ? 'queued' : 'no-fuel';
    this.onSelection({ reason, cell, u, v });
    if (cell.ignitable) this.enqueue({ type: 'ignite', payload: { u, v, ...DEFAULT_IGNITION } });
  }
}
