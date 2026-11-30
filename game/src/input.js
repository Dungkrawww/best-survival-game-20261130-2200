// input.js — keyboard and mouse, translated into one plain state object.
// One job: read the hardware, never decide what the game does with it.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 640, y: 400, down: false, clicked: false, right: false },
    pressed: new Set(), // keys pressed since last consume (edge-triggered)
  };

  const keyName = (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ') return 'space';
    return k;
  };

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 800,
    };
  };

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (e.button === 0) {
      input.mouse.down = true;
      input.mouse.clicked = true;
    }
    if (e.button === 2) input.mouse.right = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouse.down = false;
    if (e.button === 2) input.mouse.right = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  input.consumePressed = (k) => {
    if (input.pressed.has(k)) {
      input.pressed.delete(k);
      return true;
    }
    return false;
  };
  input.consumeClick = () => {
    if (input.mouse.clicked) {
      input.mouse.clicked = false;
      return true;
    }
    return false;
  };
  input.endFrame = () => {
    input.pressed.clear();
    input.mouse.clicked = false;
  };

  return input;
}
