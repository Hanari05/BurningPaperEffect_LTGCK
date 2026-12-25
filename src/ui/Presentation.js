// Demo inputs are ordinary commands on the same fixed-step clock.
export const EXAMPLES = {
  A: [{u:.5, v:.5, power:.1, duration:.1}],
  B: [{u:.5, v:.5}],
  C: [{u:.259, v:.832}],
  D: [{u:.3, v:.5}, {u:.7, v:.5}],
};

export function bindPresentation(root, controller, view, signal) {
  const get = selector => root.querySelector(selector);
  const on = (node, event, fn) => node.addEventListener(event, fn, {signal});
  const click = id => get('#' + id).click();
  const dock = get('.stage-tools');
  const paused = () => get('#pause').getAttribute('aria-pressed') === 'true';
  const panel = get('.panel');
  let grid = true;
  let presenting = false;
  let stageGrid = false;
  let timer;
  function wake() {
    if (!presenting) return;
    dock.classList.remove('quiet');
    clearTimeout(timer);
    timer = setTimeout(() => dock.classList.add('quiet'), 2600);
  }
  on(signal, 'abort', () => clearTimeout(timer));
  on(get('#scene'), 'pointermove', wake);
  on(get('#scene'), 'pointerdown', wake);
  on(dock, 'pointermove', wake);
  on(get('#grid-toggle'), 'click', () => {
    if (presenting) {
      stageGrid = !stageGrid;
      view.showGrid(stageGrid);
      return;
    }
    grid = !grid;
    get('#grid-toggle').setAttribute('aria-pressed', String(grid));
    get('#grid-toggle').textContent = grid ? 'Ẩn lưới' : 'Hiện lưới';
    view.showGrid(grid);
  });
  on(get('#home-view'), 'click', () => get('[data-view="angled"]').click());
  on(get('#present'), 'click', () => {
    presenting = !presenting;
    root.classList.toggle('presenting', presenting);
    panel.hidden = presenting;
    dock.hidden = !presenting;
    stageGrid = false;
    view.showGrid(!presenting && grid);
    if (presenting) {
      document.activeElement?.blur();
      root.scrollIntoView({block:'start'});
      wake();
    } else {
      get('#present').focus({preventScroll:true});
    }
  });
  for (const button of dock.querySelectorAll('button')) {
    on(button, 'click', () => {
      click(button.dataset.action);
      button.blur();
      wake();
    });
  }
  on(get('#pause'), 'click', () => {
    get('[data-action="pause"]').textContent = paused() ? 'Tiếp tục' : 'Tạm dừng';
  });
  const full = get('#fullscreen');
  const mirror = get('[data-action="fullscreen"]');
  if (!document.fullscreenEnabled) full.hidden = mirror.hidden = true;
  on(full, 'click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      get('#feedback').textContent = 'Trình duyệt chưa cho phép toàn màn hình. Hãy thử F11.';
    }
  });
  on(document, 'fullscreenchange', () => {
    full.textContent = mirror.textContent = document.fullscreenElement ? 'Thu nhỏ' : 'Toàn màn hình';
  });
  on(document, 'keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,select,textarea,[contenteditable]')) return;
    if (e.code === 'Space' && e.target.matches('button,summary')) return;
    const action = {KeyP:'present', KeyG:'grid-toggle', KeyH:'home-view',
      KeyF:'fullscreen', Space:'pause', Escape: presenting ? 'present' : null}[e.code];
    if (!action) return;
    e.preventDefault();
    click(action);
    wake();
  });
  controller.onQuality = (current, pending) => {
    const label = value => get('#quality option[value="' + value + '"]').textContent;
    const note = get('#pending');
    note.hidden = !pending;
    note.textContent = pending ? 'Đang dùng ' + label(current) + '. ' + label(pending) +
      ' sẽ áp dụng khi đặt lại hoặc chạy mẫu.' : '';
  };
  on(get('#run-example'), 'click', () => {
    if (paused()) click('pause');
    for (const [selector, value] of [['#time-scale','1'],['#wind-speed','0'],
      ['#wind-angle','0'],['#wind-gust','0'],['#field','off']]) {
      const input = get(selector);
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    }
    controller.enqueue({type:'reset'});
    for (const payload of EXAMPLES[get('#example').value]) controller.enqueue({type:'ignite',payload});
  });
}
