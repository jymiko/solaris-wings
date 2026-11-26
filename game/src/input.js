export function createInputHandler(canvas, actions) {
  const keys = new Set();
  let mouseYoke = false;
  let mousePitch = 0;
  let mouseRoll = 0;
  let dropQueued = false;

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    if (!keys.has(code)) {
      if (code === 'KeyG') actions.onToggleGear?.();
      if (code === 'KeyF') actions.onCycleFlaps?.();
      if (code === 'KeyC') actions.onToggleCamera?.();
      if (code === 'KeyM') mouseYoke = !mouseYoke;
      if (code === 'KeyX') dropQueued = true;
      if (code === 'KeyR') actions.onRestart?.();
      if (code === 'KeyP' || code === 'Escape') actions.onTogglePause?.();
    }
    keys.add(code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener('mousemove', (e) => {
    if (!mouseYoke) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseRoll = Math.abs(nx) < 0.08 ? 0 : Math.max(-1, Math.min(1, nx));
    mousePitch = Math.abs(ny) < 0.08 ? 0 : Math.max(-1, Math.min(1, -ny));
  });

  function sample() {
    const kbPitch = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
    const kbRoll = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const yaw = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    const throttleUp = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('ArrowUp');
    const throttleDown = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('ArrowDown');
    const dropPressed = dropQueued;
    dropQueued = false;

    return {
      pitch: Math.max(-1, Math.min(1, kbPitch + (mouseYoke ? mousePitch : 0))),
      roll: Math.max(-1, Math.min(1, kbRoll + (mouseYoke ? mouseRoll : 0))),
      yaw,
      throttleUp,
      throttleDown,
      afterburner: keys.has('Space'),
      airbrake: keys.has('KeyB'),
      dropPressed,
      mouseYoke,
    };
  }

  return { sample };
}
