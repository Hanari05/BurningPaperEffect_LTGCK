const selectionMessages = {
  outside: 'Hãy chọn bên trong tờ giấy.',
  hole: 'Đây là lỗ thủng. Không thể châm lửa.',
  'no-fuel': 'Vật liệu tại ô này đã trơ. Không thể châm lửa.',
  queued: 'Đã xếp lệnh châm lửa.',
  accepted: 'Đã đặt nguồn nhiệt tại điểm chọn.',
  reset: 'Giấy đã được khôi phục. Nhấp vào giấy để châm lửa.',
};

export class Controls {
  constructor(root, { enqueue, signal }) {
    this.feedback = root.querySelector('#feedback');
    const send = (type, payload) => enqueue({ type, payload });
    const listen = (selector, type, handler) => root.querySelector(selector)
      .addEventListener(type, handler, { signal });
    const pause = root.querySelector('#pause');
    let paused = false;
    pause.addEventListener('click', () => {
      paused = !paused;
      pause.setAttribute('aria-pressed', String(paused));
      pause.textContent = paused ? 'Tiếp tục' : 'Tạm dừng';
      send('set-paused', { paused });
    }, { signal });
    listen('#reset', 'click', () => send('reset'));
    listen('#time-scale', 'change', event => send('set-time-scale', { timeScale: Number(event.target.value) }));
    listen('#field', 'change', event => send('set-debug-mode', { mode: event.target.value }));
    listen('#quality', 'change', event => send('set-quality', { quality: event.target.value }));
    for (const button of root.querySelectorAll('[data-view]')) {
      button.addEventListener('click', () => send('set-view', { view: button.dataset.view }), { signal });
    }

    const speed = root.querySelector('#wind-speed');
    const angle = root.querySelector('#wind-angle');
    const gust = root.querySelector('#wind-gust');
    const speedValue = root.querySelector('#wind-speed-value');
    const angleValue = root.querySelector('#wind-angle-value');
    const gustValue = root.querySelector('#wind-gust-value');
    const updateWind = () => {
      const settings = { speed: speed.valueAsNumber, angleDeg: angle.valueAsNumber, gustStrength: gust.valueAsNumber };
      speedValue.value = `${settings.speed.toFixed(2)} m/s`;
      angleValue.value = `${settings.angleDeg}°`;
      gustValue.value = settings.gustStrength.toFixed(2);
      send('set-wind', settings);
    };
    for (const slider of [speed, angle, gust]) slider.addEventListener('input', updateWind, { signal });
  }

  showResult({ reason }) {
    this.feedback.textContent = selectionMessages[reason];
  }
}
