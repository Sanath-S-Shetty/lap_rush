// On-screen controls for phones and tablets.
//
// These only ever set the same `keys` flags the keyboard sets, so the physics, the
// prediction and the netcode never know the difference between a thumb and a key.

// A phone is "coarse pointer AND no hover" - that is true for touchscreens and false
// for a laptop trackpad, which is what we want. Touch laptops still get a keyboard.
export function isTouchDevice() {
  // ?touch=1 forces them on (touchscreen laptops, testing), ?touch=0 forces them off
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  if (!window.matchMedia) return 'ontouchstart' in window;
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

export function createTouch(root, keys, opts) {
  const onItem = (opts && opts.onItem) || (() => {});
  let autoGas = true;          // phones default to driving themselves forward
  const buttons = [];

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // A pad that holds a key down for as long as a finger is on it. Pointer capture keeps
  // it held even if the thumb slides off, and release fires on every possible end event
  // so a button can never get stuck down.
  function pad(cls, label, onDown, onUp) {
    const b = el('button', 'tpad ' + cls, label);
    b.type = 'button';
    const press = (e) => {
      e.preventDefault();
      if (b.dataset.on) return;
      b.dataset.on = '1';
      b.classList.add('held');
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* not critical */ }
      onDown();
    };
    const release = (e) => {
      if (e) e.preventDefault();
      if (!b.dataset.on) return;
      delete b.dataset.on;
      b.classList.remove('held');
      onUp();
    };
    b.addEventListener('pointerdown', press);
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', () => release());
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    buttons.push({ el: b, release });
    return b;
  }

  // ---- left thumb: steering ----
  const left = el('div', 'tside tleft');
  left.append(
    pad('tsteer', '◀', () => { keys.left = true; }, () => { keys.left = false; }),
    pad('tsteer', '▶', () => { keys.right = true; }, () => { keys.right = false; }),
  );

  // ---- right thumb: driving and items ----
  const right = el('div', 'tside tright');
  const gas = pad('tgas', 'GO', () => { keys.up = true; }, () => { keys.up = false; });
  // cut the throttle the instant the brake goes down, rather than on the next frame
  const brake = pad('tbrake', 'BRAKE', () => { keys.down = true; keys.up = false; }, () => { keys.down = false; });
  const drift = pad('tdrift', 'DRIFT', () => { keys.drift = true; }, () => { keys.drift = false; });
  const item = pad('titem', 'ITEM', () => { keys.fire = true; onItem(); }, () => { keys.fire = false; });
  right.append(brake, drift, item, gas);

  // ---- auto-accelerate toggle ----
  const auto = el('button', 'tauto on', 'AUTO GO');
  auto.type = 'button';
  function applyAuto() {
    auto.classList.toggle('on', autoGas);
    auto.textContent = autoGas ? 'AUTO GO' : 'MANUAL';
    gas.hidden = autoGas;
    if (!autoGas) keys.up = false;
  }
  auto.addEventListener('click', (e) => { e.preventDefault(); autoGas = !autoGas; applyAuto(); });
  applyAuto();

  root.append(left, right, auto);
  root.hidden = false;

  // Let go of everything if the page is hidden or loses focus, so nothing sticks on.
  const releaseAll = () => { for (const b of buttons) b.release(); };
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  return {
    // called every frame while racing: auto-gas holds the throttle unless braking
    update(racing) {
      if (!racing) { releaseAll(); return; }
      if (autoGas) keys.up = !keys.down;
    },
    releaseAll,
    get autoGas() { return autoGas; },
  };
}
