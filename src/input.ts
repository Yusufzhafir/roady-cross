import type { Dir } from './sim/sim';

export interface Actions {
  move(dir: Dir): void;
  honk(): void;
  confirm(): void;
  back(): void;
}

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};
const SWIPE = 22;

/** Keyboard, touch, mouse and gamepad, all reduced to four actions. */
export function listen(surface: HTMLElement, actions: Actions) {
  // Focus rings only help people who are using a keyboard.
  window.addEventListener('keydown', () => document.documentElement.classList.add('keys'), true);
  window.addEventListener('pointerdown', () => document.documentElement.classList.remove('keys'), true);

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const dir = KEYS[e.code];
    const onControl = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
    if (dir) {
      e.preventDefault();
      actions.move(dir);
    } else if (e.code === 'KeyH' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || (e.code === 'Space' && !onControl)) {
      e.preventDefault();
      actions.honk();
    } else if (e.code === 'Enter' && !onControl) actions.confirm();
    else if (e.code === 'Escape' || e.code === 'KeyP') {
      // Otherwise the same key press would close the pause sheet it just opened.
      e.preventDefault();
      actions.back();
    }
  });

  onSwipe(surface, actions.move, () => actions.move('up'));

  blockZoom();
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** Browsers ignore user-scalable=no for trackpads, and Safari for fingers too, so pinches are stopped here. */
function blockZoom() {
  // Someone who is zoomed in anyway must be able to pinch back out.
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  // Safari on a Mac zooms on every step of a pinch, so stopping only the start is not enough.
  let blocking = false;
  document.addEventListener('gesturestart', (e) => {
    blocking = !zoomed();
    if (blocking) e.preventDefault();
  });
  for (const step of ['gesturechange', 'gestureend']) document.addEventListener(step, (e) => { if (blocking) e.preventDefault(); });
  // Everywhere else a trackpad pinch arrives as a wheel with Ctrl held.
  window.addEventListener('wheel', (e) => { if (e.ctrlKey && !zoomed()) e.preventDefault(); }, { passive: false });
}

/** Fires as soon as a finger has clearly moved, without waiting for it to lift. */
export function onSwipe(el: HTMLElement, swipe: (dir: Dir) => void, tap?: () => void) {
  const starts = new Map<number, { x: number; y: number }>();
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    starts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  el.addEventListener('pointermove', (e) => {
    const s = starts.get(e.pointerId);
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    starts.delete(e.pointerId);
    swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  });
  el.addEventListener('pointerup', (e) => {
    if (starts.delete(e.pointerId)) tap?.();
  });
  el.addEventListener('pointercancel', (e) => starts.delete(e.pointerId));
}

/** Call once per frame. Buttons act when pressed, not while held. */
export function gamepadPoller(actions: Actions) {
  let held = new Set<string>();
  return () => {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return;
    const now = new Set<string>();
    const [lx, ly] = pad.axes;
    if (pad.buttons[12]?.pressed || ly < -0.6) now.add('up');
    if (pad.buttons[13]?.pressed || ly > 0.6) now.add('down');
    if (pad.buttons[14]?.pressed || lx < -0.6) now.add('left');
    if (pad.buttons[15]?.pressed || lx > 0.6) now.add('right');
    if (pad.buttons[0]?.pressed) now.add('confirm');
    if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) now.add('honk');
    if (pad.buttons[9]?.pressed) now.add('back');
    for (const action of now) {
      if (held.has(action)) continue;
      if (action === 'honk' || action === 'confirm' || action === 'back') actions[action]();
      else actions.move(action as Dir);
    }
    held = now;
  };
}
