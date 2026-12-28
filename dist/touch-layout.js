// A missing position follows the responsive HUD. Only dragged centres are
// stored, relative to the viewport, so resizing one key can't reflow its row.
const STORAGE_KEY = 'meteor-touch-layout-v1';
const defaultSkin = { stickSkin: 'butterfly', stickColor: 'gold', flowerColor: 'violet' };
const palettes = {
  butterfly: { gold: '月白浅金', jade: '青玉', violet: '藤紫', ice: '冰蓝银白' },
  flower: { gold: '金桂', jade: '青莲', violet: '紫鸢', ice: '雪蕊' }
};
const colorKey = skin => skin === 'flower' ? 'flowerColor' : 'stickColor';
const controls = '.touch-joystick, [data-action]';
const keyOf = element => element.dataset.action || 'stick';
const orientation = () => innerWidth > innerHeight ? 'landscape' : 'portrait';
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));

export function readTouchLayout(storage, keys) {
  const result = { landscape: {}, portrait: {}, ...defaultSkin };
  let stored;
  try { stored = JSON.parse(storage.getItem(STORAGE_KEY)); } catch { return result; }
  if (stored?.stickSkin === 'flower') result.stickSkin = 'flower';
  for (const skin of Object.keys(palettes)) {
    const key = colorKey(skin);
    if (Object.keys(palettes[skin]).includes(stored?.[key])) result[key] = stored[key];
  }
  for (const mode of ['landscape', 'portrait']) {
    for (const key of keys) {
      const item = stored?.[mode]?.[key];
      if (!item || typeof item !== 'object') continue;
      const entry = {};
      if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
        entry.x = clamp(item.x, 0, 1);
        entry.y = clamp(item.y, 0, 1);
      }
      if (Number.isFinite(item.size)) entry.size = clamp(item.size, 70, 160);
      if (Number.isFinite(item.opacity)) entry.opacity = clamp(item.opacity, 20, 100);
      result[mode][key] = entry;
    }
  }
  return result;
}

export function controlFrame(base, item, bounds, viewport) {
  const scale = Math.min((item.size ?? 100) / 100, bounds.width / base.width, bounds.height / base.width);
  const radius = base.width * scale / 2;
  return {
    x: clamp(item.x == null ? base.x : item.x * viewport.width, bounds.left + radius, bounds.right - radius),
    y: clamp(item.y == null ? base.y : item.y * viewport.height, bounds.top + radius, bounds.bottom - radius),
    scale, radius
  };
}

// Read the untransformed CSS geometry once per resize, never on pointermove.
// The same transforms affect rendering, hit testing and joystick travel.
function measure(root, layout) {
  root.dataset.skin = layout.stickSkin;
  root.dataset.color = layout[colorKey(layout.stickSkin)];
  const elements = [...root.querySelectorAll(controls)];
  for (const el of elements) {
    el.style.transform = '';
    el.style.opacity = '';
  }
  const bounds = root.querySelector('.touch-layout-bounds').getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const viewport = { width: innerWidth, height: innerHeight };
  const bases = new Map();
  for (const el of elements) {
    const { left, top, width } = el.getBoundingClientRect();
    if (!width) continue;
    bases.set(keyOf(el), { el, x: left + width / 2, y: top + width / 2, width });
  }
  return function place(key, item = {}) {
    const base = bases.get(key);
    if (!base) return;
    const frame = controlFrame(base, item, bounds, viewport);
    const { x, y, scale } = frame;
    base.el.style.transform = `translate(${x - base.x}px, ${y - base.y}px) scale(${scale})`;
    base.el.style.opacity = (item.opacity ?? 100) / 100;
    return frame;
  };
}

export function mountTouchLayout(root, dialog, storage) {
  const keys = [...root.querySelectorAll(controls)].map(keyOf);
  const target = dialog.querySelector('#touch-target');
  const color = dialog.querySelector('#touch-stick-color');
  const size = dialog.querySelector('#touch-size');
  const opacity = dialog.querySelector('#touch-opacity');
  const marker = dialog.querySelector('.touch-layout-marker');
  const status = dialog.querySelector('[role=status]');
  const help = dialog.querySelector('#touch-layout-help');
  const movement = dialog.querySelectorAll('[data-movement]');
  let saved = readTouchLayout(storage, keys);
  let preview, draft, mode, place, selected, frame, drag;

  function apply() {
    const render = measure(root, saved);
    if (!render) return;
    for (const [key, item] of Object.entries(saved[orientation()])) render(key, item);
  }

  function drawSelection() {
    frame = place(selected, draft[mode][selected]);
    marker.style.left = frame.x + 'px';
    marker.style.top = frame.y + 'px';
    marker.style.width = 2 * frame.radius + 8 + 'px';
  }

  function updateSlider(slider) {
    const percent = slider.value + '%';
    slider.labels[0].querySelector('output').value = percent;
    slider.setAttribute('aria-valuetext', percent);
    const progress = (slider.valueAsNumber - slider.min) / (slider.max - slider.min);
    slider.style.setProperty('--fill', progress * 100 + '%');
  }

  function select(key) {
    selected = target.value = key;
    const item = draft[mode][key];
    size.value = item?.size ?? 100;
    opacity.value = item?.opacity ?? 100;
    updateSlider(size);
    updateSlider(opacity);
    for (const el of preview.querySelectorAll(controls)) {
      el.setAttribute('aria-pressed', String(keyOf(el) === key));
    }
    drawSelection();
  }

  function refresh() {
    drag = null;
    mode = orientation();
    dialog.querySelector('[data-layout-orientation]').textContent = mode === 'landscape' ? '横屏' : '竖屏';
    const skin = draft.stickSkin;
    for (const button of movement) {
      const option = button.dataset.movement === 'stick' ? 'butterfly' : 'flower';
      button.setAttribute('aria-pressed', String(option === skin));
      button.dataset.color = draft[colorKey(option)];
    }
    const palette = palettes[skin];
    if (color.dataset.skin !== skin) {
      color.replaceChildren(...Object.entries(palette).map(([key, label]) => new Option(label, key)));
      color.dataset.skin = skin;
    }
    color.value = draft[colorKey(skin)];
    color.closest('label').dataset.color = color.value;
    dialog.querySelector('[data-color-name]').textContent = palette[color.value];
    place = measure(preview, draft);
    if (!place) return;
    for (const [key, item] of Object.entries(draft[mode])) place(key, item);
    select(selected);
  }

  function open() {
    if (dialog.open) return;
    // Preview copies have no combat listeners. Keep the pause menu or settings
    // underneath, including their scroll position and keyboard focus.
    preview?.remove();
    preview = root.cloneNode(true);
    const stick = preview.querySelector('.touch-joystick');
    stick.setAttribute('role', 'button');
    stick.tabIndex = 0;
    for (const el of preview.querySelectorAll(controls)) {
      el.setAttribute('aria-label', target.querySelector(`[value="${keyOf(el)}"]`).textContent);
    }
    dialog.append(preview);
    draft = structuredClone(saved);
    selected = 'attack';
    status.hidden = true;
    help.hidden = false;
    dialog.showModal();
    refresh();
  }

  function move(x, y) {
    help.hidden = true;
    const item = draft[mode][selected] ??= {};
    item.x = x / innerWidth;
    item.y = y / innerHeight;
    drawSelection();
    // Keep the clamped centre, even if the pointer travelled off screen.
    item.x = frame.x / innerWidth;
    item.y = frame.y / innerHeight;
  }

  dialog.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag || event.target.closest('.touch-layout-tools')) return;
    const el = event.target.closest(controls);
    if (!el) return;
    event.preventDefault();
    select(keyOf(el));
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: frame };
    el.setPointerCapture(event.pointerId);
  });
  dialog.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) >= 3) drag.moved = true;
    if (drag.moved) move(drag.origin.x + dx, drag.origin.y + dy);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    dialog.addEventListener(type, event => { if (event.pointerId === drag?.id) drag = null; });
  }
  dialog.addEventListener('contextmenu', event => event.preventDefault());
  dialog.addEventListener('click', event => {
    if (drag) return;
    const el = event.target.closest(controls);
    if (event.target === dialog) move(event.clientX, event.clientY);
    else if (el) select(keyOf(el));
  });
  dialog.addEventListener('keydown', event => {
    const el = event.target.closest(controls);
    if (!el) return;
    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const delta = offsets[event.key];
    if (!delta && event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    select(keyOf(el));
    if (delta) move(frame.x + delta[0], frame.y + delta[1]);
  });

  for (const button of movement) {
    button.addEventListener('click', () => {
      draft.stickSkin = button.dataset.movement === 'flower' ? 'flower' : 'butterfly';
      selected = 'stick';
      refresh();
    });
  }
  target.addEventListener('change', () => select(target.value));
  color.addEventListener('change', () => {
    draft[colorKey(draft.stickSkin)] = color.value;
    selected = 'stick';
    refresh();
  });
  for (const slider of [size, opacity]) {
    slider.addEventListener('input', () => {
      const item = draft[mode][selected] ??= {};
      item[slider === size ? 'size' : 'opacity'] = slider.valueAsNumber;
      updateSlider(slider);
      drawSelection();
    });
  }
  dialog.querySelector('[data-layout-reset]').addEventListener('click', () => {
    draft[mode] = {};
    Object.assign(draft, defaultSkin);
    refresh();
  });
  dialog.querySelector('[data-layout-save]').addEventListener('click', () => {
    try { storage.setItem(STORAGE_KEY, JSON.stringify(draft)); }
    catch {
      status.textContent = '无法保存设置，请检查本机存储权限。';
      status.hidden = false;
      return;
    }
    saved = draft;
    apply();
    dialog.close();
  });
  dialog.querySelector('[data-layout-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    preview.remove();
    preview = draft = drag = place = null;
  });
  window.addEventListener('resize', () => {
    apply();
    if (dialog.open) refresh();
  });
  return { open, apply };
}
