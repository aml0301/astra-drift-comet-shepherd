// Keyboard and mouse input for a twin-stick ship: WASD or arrows steer in
// eight directions, the mouse aims, Space or the mouse button fires.
// One-shot presses (confirm, pause, mute) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost or doubled.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_LEFT = new Set(['ArrowLeft', 'KeyA']);
const MOVE_RIGHT = new Set(['ArrowRight', 'KeyD']);
const MOVE_UP = new Set(['ArrowUp', 'KeyW']);
const MOVE_DOWN = new Set(['ArrowDown', 'KeyS']);
const FIRE_KEYS = new Set(['Space']);
const CONFIRM_KEYS = new Set(['Space', 'Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);

export function createInput(canvas, view) {
  const held = { left: false, right: false, up: false, down: false, fireKey: false, firePointer: false };
  let actions = 0;
  const pointer = { x: 0, y: 0, seen: false };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const pixelX = (event.clientX - rect.left) * scaleX;
    const pixelY = (event.clientY - rect.top) * scaleY;
    pointer.x = (pixelX - view.x) / view.scale;
    pointer.y = (pixelY - view.y) / view.scale;
    pointer.seen = true;
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_LEFT.has(event.code)) held.left = true;
    else if (MOVE_RIGHT.has(event.code)) held.right = true;
    else if (MOVE_UP.has(event.code)) held.up = true;
    else if (MOVE_DOWN.has(event.code)) held.down = true;
    else if (FIRE_KEYS.has(event.code)) {
      held.fireKey = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (MOVE_LEFT.has(event.code)) held.left = false;
    else if (MOVE_RIGHT.has(event.code)) held.right = false;
    else if (MOVE_UP.has(event.code)) held.up = false;
    else if (MOVE_DOWN.has(event.code)) held.down = false;
    else if (FIRE_KEYS.has(event.code)) held.fireKey = false;
  });

  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = held.fireKey = held.firePointer = false;
  });

  canvas.addEventListener('pointermove', toField);
  canvas.addEventListener('pointerdown', (event) => {
    toField(event);
    held.firePointer = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => { held.firePointer = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Steering vector: each axis -1, 0 or 1 (diagonals are normalised by the world). */
    moveVector() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    /** True while Space or the mouse button is held down. */
    firing() { return held.fireKey || held.firePointer; },
    /** The aim point in field coordinates, or null until the mouse first moves. */
    aimPoint() { return pointer.seen ? pointer : null; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
