// Keyboard and mouse, in one place. The game reads keys by code (arrows and
// WASD both steer), and the mouse only ever clicks buttons the game draws.
// `pressed` answers a key once per physical press, so menus do not double-fire.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressedKeys: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 },
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressedKeys.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvas(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvas(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.down = true;
  });
  window.addEventListener('mouseup', (event) => {
    const point = toCanvas(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.down = false;
    input.mouse.clicked = true;
    input.mouse.clickX = point.x;
    input.mouse.clickY = point.y;
  });

  input.down = (code) => input.keys.has(code);
  input.pressed = (code) => {
    if (input.pressedKeys.has(code)) {
      input.pressedKeys.delete(code);
      return true;
    }
    return false;
  };
  // The driving state the race reads each step: throttle, brake, steer and
  // drift, from arrows or WASD plus Space.
  input.drive = () => {
    const up = input.keys.has('ArrowUp') || input.keys.has('KeyW');
    const down = input.keys.has('ArrowDown') || input.keys.has('KeyS');
    const left = input.keys.has('ArrowLeft') || input.keys.has('KeyA');
    const right = input.keys.has('ArrowRight') || input.keys.has('KeyD');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift: input.keys.has('Space'),
    };
  };
  input.consumeClick = () => {
    if (!input.mouse.clicked) return null;
    input.mouse.clicked = false;
    return { x: input.mouse.clickX, y: input.mouse.clickY };
  };
  input.endFrame = () => {
    input.pressedKeys.clear();
  };
  return input;
}

// True when a click point falls inside a drawn button rectangle.
export function insideButton(point, rect) {
  return point !== null
    && point.x >= rect.x && point.x <= rect.x + rect.width
    && point.y >= rect.y && point.y <= rect.y + rect.height;
}
