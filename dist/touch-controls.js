// Eight-way touch input uses the same press/release commands as the keyboard.
// Re-entering a direction after returning to the centre produces a fresh tap.
export function joystickDirections(x, y, deadZone = .2) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < deadZone) return [];
  const sector = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8;
  return [ ['right'], ['back', 'right'], ['back'], ['back', 'left'],
    ['left'], ['forward', 'left'], ['forward'], ['forward', 'right'] ][sector];
}

export function mountTouchControls(root, { enabled, action }) {
  const stick = root.querySelector('.touch-joystick');
  const buttons = [...root.querySelectorAll('[data-action]')];
  const held = new Map();
  const listeners = [];
  let stickPointer = null, directions = [];
  const bind = (target, type, listener) => {
    target.addEventListener(type, listener);
    listeners.push(() => target.removeEventListener(type, listener));
  };
  const capture = (element, pointer) => { try { element.setPointerCapture(pointer); } catch {} };
  const releaseCapture = (element, pointer) => { try { if (element.hasPointerCapture(pointer)) element.releasePointerCapture(pointer); } catch {} };
  function setStickDirections(next) {
    const aim = next.join(' ');
    if ((stick.dataset.aim || '') !== aim) stick.dataset.aim = aim;
    // Release before pressing when the same finger changes direction.
    for (const direction of directions) if (!next.includes(direction)) action(direction, false);
    for (const direction of next) if (!directions.includes(direction)) action(direction, true);
    directions = next;
  }
  function releaseStick() {
    const pointer = stickPointer;
    stickPointer = null;
    setStickDirections([]);
    stick.classList.remove('is-active');
    stick.style.setProperty('--stick-x', '0px');
    stick.style.setProperty('--stick-y', '0px');
    if (pointer !== null) releaseCapture(stick, pointer);
  }
  function releaseButton(button) {
    const pointer = held.get(button);
    if (pointer === undefined) return;
    held.delete(button);
    button.classList.remove('is-pressed');
    action(button.dataset.action, false);
    releaseCapture(button, pointer);
  }
  function reset() {
    // Cancel a charged jump before releasing its button on interruption.
    if (stickPointer !== null || held.size) action('clear', false);
    releaseStick();
    for (const button of buttons) releaseButton(button);
  }
  function moveStick(event) {
    if (event.pointerId !== stickPointer) return;
    event.preventDefault();
    if (!enabled()) { reset(); return; }
    const rect = stick.getBoundingClientRect();
    const travel = Math.max(1, Math.min(rect.width, rect.height) * .29);
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    // The layout scales the entire stick. Translate its knob in local CSS
    // pixels, but keep the input threshold relative to the on-screen radius.
    const localTravel = (stick.offsetWidth || rect.width) * .29;
    const scale = localTravel / Math.max(travel, Math.hypot(x, y));
    stick.style.setProperty('--stick-x', `${x * scale}px`);
    stick.style.setProperty('--stick-y', `${y * scale}px`);
    setStickDirections(joystickDirections(x / travel, y / travel));
  }
  bind(stick, 'pointerdown', event => {
    if (!enabled() || stickPointer !== null || event.button !== 0) return;
    event.preventDefault();
    stickPointer = event.pointerId;
    capture(stick, stickPointer);
    stick.classList.add('is-active');
    moveStick(event);
  });
  bind(stick, 'pointermove', moveStick);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) bind(stick, type, event => {
    if (event.pointerId === stickPointer) { event.preventDefault(); releaseStick(); }
  });
  for (const button of buttons) {
    bind(button, 'pointerdown', event => {
      event.preventDefault();
      if (!enabled() || held.has(button) || event.button !== 0) return;
      held.set(button, event.pointerId);
      capture(button, event.pointerId);
      button.classList.add('is-pressed');
      // Open a dialog after the finger lifts, so its release cannot hit the
      // newly opened backdrop and immediately dismiss the weapon picker.
      if (button.dataset.action !== 'switch') action(button.dataset.action, true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) bind(button, type, event => {
      if (held.get(button) !== event.pointerId) return;
      event.preventDefault();
      if (type !== 'pointerup' && button.dataset.action === 'jump') reset();
      else releaseButton(button);
    });
    if (button.dataset.action === 'switch') bind(button, 'click', event => {
      event.preventDefault();
      if (enabled()) action('switch', true);
    });
  }
  bind(root, 'contextmenu', event => event.preventDefault());
  bind(window, 'blur', reset);
  bind(document, 'visibilitychange', () => { if (document.hidden) reset(); });
  return { reset, dispose() { reset(); for (const remove of listeners) remove(); } };
}
