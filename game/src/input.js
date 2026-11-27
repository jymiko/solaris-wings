export function createInputHandler(canvas, actions) {
  const keys = new Set();
  let mouseYoke = false;
  let invertPitch = false;
  let mousePitch = 0;
  let mouseRoll = 0;
  let dropQueued = false;
  let wheelDelta = 0;

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    if (!keys.has(code)) {
      if (code === 'KeyG') actions.onToggleGear?.();
      if (code === 'KeyF') actions.onCycleFlaps?.();
      if (code === 'KeyT') actions.onToggleTailhook?.();
      if (code === 'KeyC') actions.onCycleCamera?.();
      if (code === 'Digit1') actions.onSetCamera?.('chase');
      if (code === 'Digit2') actions.onSetCamera?.('cockpit');
      if (code === 'Digit3') actions.onSetCamera?.('wingman');
      if (code === 'KeyM') {
        mouseYoke = !mouseYoke;
        mousePitch = 0;
        mouseRoll = 0;
        actions.onToggleYoke?.(mouseYoke);
      }
      if (code === 'KeyI') {
        invertPitch = !invertPitch;
        actions.onToggleInvert?.(invertPitch);
      }
      if (code === 'KeyV') actions.onToggleMute?.();
      if (code === 'KeyH') actions.onToggleHelp?.();
      if (code === 'KeyX' || code === 'Enter') dropQueued = true;
      if (code === 'KeyR') actions.onRestart?.();
      if (code === 'KeyP' || code === 'Escape') actions.onTogglePause?.();
    }
    keys.add(code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    if (!mouseYoke) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseRoll = Math.abs(nx) < 0.06 ? 0 : Math.max(-1, Math.min(1, nx * 1.15));
    mousePitch = Math.abs(ny) < 0.06 ? 0 : Math.max(-1, Math.min(1, -ny * 1.15));
  });

  canvas.addEventListener('mousedown', (e) => {
    if (mouseYoke && e.button === 2) {
      mousePitch = 0;
      mouseRoll = 0;
    }
  });

  canvas.addEventListener('contextmenu', (e) => {
    if (mouseYoke) e.preventDefault();
  });

  window.addEventListener(
    'wheel',
    (e) => {
      wheelDelta += -Math.sign(e.deltaY) * 0.04;
    },
    { passive: true }
  );

  function sample() {
    const pitchSign = invertPitch ? -1 : 1;
    const rawPitch =
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    const kbPitch = rawPitch * pitchSign;
    const kbRoll =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const yaw = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    const throttleUp = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal');
    const throttleDown = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus');
    const dropPressed = dropQueued;
    const wheelThrottleDelta = wheelDelta;
    dropQueued = false;
    wheelDelta = 0;

    return {
      pitch: Math.max(-1, Math.min(1, kbPitch + (mouseYoke ? mousePitch * pitchSign : 0))),
      roll: Math.max(-1, Math.min(1, kbRoll + (mouseYoke ? mouseRoll : 0))),
      yaw,
      throttleUp,
      throttleDown,
      wheelThrottleDelta,
      afterburner: keys.has('Space'),
      airbrake: keys.has('KeyB'),
      dropPressed,
      mouseYoke,
      mouseX: mouseRoll,
      mouseY: mousePitch,
    };
  }

  return { sample };
}
