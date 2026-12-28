/* What every game shares: the loop, sizing, start, pause, game over, score, best score and input.
 *
 * A game calls play({...}) with:
 *   size(w, h)            its world for a stage of w by h CSS pixels: {w, h} in its own units
 *   start()               a new round
 *   step()                one tick, 60 a second whatever the screen's rate; returns true when the round is over
 *   draw(ctx, css, size)  one frame in world units; css(name) reads a colour custom property
 *   score()               the number shown and kept as best
 *   key(code, repeat)     a key went down; returns true when the game used it
 * and, where it needs them:
 *   release(code)         that key went up; without a code, all of them
 *   pointer(kind, x, y, t) 'down', 'move', 'up' in world units, t in ms
 *   second(x, y)          the mouse's other button
 *   result()              how the round ended: 'over' (the default), 'won', 'draw', 'red', 'yellow'
 *   counts()              whether this round's score may be a best one
 *   lower                 true when a smaller score is the better one
 */
const TICK = 1000 / 60;
const RESTART_AFTER = 500;   // ms: a late jump must not dismiss the result it caused

export function bestKey(app, game) { return `${app}.best.${game}`; }

/** Pixel art: rows of '#', each `pixel` world units wide. */
export function sprite(ctx, rows, x, top, pixel) {
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== '#') continue;
      let n = 1;
      while (row[c + n] === '#') n++;
      ctx.fillRect(x + c * pixel, top + r * pixel, n * pixel, pixel * 1.1);   // the overlap hides hairlines between rows
      c += n;
    }
  });
}

export function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** A word centred on x, y. Worlds with words use units near a pixel: a browser rounds a font below 1px. */
export function word(ctx, text, x, y, px) {
  ctx.font = `600 ${px}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A pointer handler that calls turn(dx, dy) when the finger has gone `far`; again in the same touch unless `once`. */
export function swipes(far, turn, once) {
  let from = null;
  return (kind, x, y) => {
    if (kind === 'down') { from = [x, y]; return; }
    if (!from) return;
    const dx = x - from[0], dy = y - from[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < far) { if (kind === 'up') from = null; return; }
    if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy));
    from = once || kind === 'up' ? null : [x, y];
  };
}

/** A pointer handler that calls tap(x, y) for a press that stayed within `near`. */
export function taps(near, tap) {
  let from = null;
  return (kind, x, y) => {
    if (kind === 'down') from = [x, y];
    if (kind !== 'up' || !from) return;
    if (Math.hypot(x - from[0], y - from[1]) < near) tap(x, y);
    from = null;
  };
}

/** Left and right for a paddle or a ship: drag moves it as far as the finger goes, held arrows move it steadily. */
export function slider(move, speed) {
  let last = null, down = new Set();
  return {
    pointer(kind, x) {
      if (kind === 'move' && last !== null) move(x - last);
      last = kind === 'up' ? null : x;
    },
    key(code) { if (code !== 'ArrowLeft' && code !== 'ArrowRight') return false; down.add(code); return true; },
    release(code) { if (code) down.delete(code); else { down.clear(); last = null; } },
    step() { move(speed * (down.has('ArrowRight') - down.has('ArrowLeft'))); },
  };
}

export function play(game) {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), canvas = $('canvas'), veil = $('veil');
  const ctx = canvas.getContext('2d');
  const store = bestKey(document.body.dataset.app, stage.dataset.game);
  let state = 'ready', size, scale = 1, last = 0, owed = 0, overAt = 0, held = null, best = 0, colours = {};
  try { best = Number(localStorage.getItem(store)) || 0; } catch { /* private window: no best score */ }

  const css = (name) => (colours[name] ??= getComputedStyle(stage).getPropertyValue(name).trim());

  function show() {
    $('score').textContent = game.score();
    $('best').textContent = best || '–';
  }

  function set(next, title, action) {
    state = next;
    stage.dataset.state = next;
    held = null;
    game.release?.();
    veil.hidden = next === 'running';
    if (next === 'running') canvas.focus({ preventScroll: true });
    else { $('veil-title').textContent = title; $('veil-action').textContent = action; }
  }

  function fit() {
    // The veil and the canvas are out of flow, so the stage has the room that is left, never the canvas's own.
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    size = game.size(w, h);
    scale = Math.min(w / size.w, h / size.h);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${size.w * scale}px`;
    canvas.style.height = `${size.h * scale}px`;
    canvas.width = Math.round(size.w * scale * dpr);
    canvas.height = Math.round(size.h * scale * dpr);
    paint();
  }

  function paint() {
    ctx.setTransform(canvas.width / size.w, 0, 0, canvas.height / size.h, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    game.draw(ctx, css, size);
  }

  function frame(now) {
    if (state !== 'running') return;
    owed = Math.min(owed + now - last, 100);   // a stalled tab does not fast-forward the game
    last = now;
    while (owed >= TICK) {
      owed -= TICK;
      if (game.step()) { over(now); break; }
    }
    show();
    paint();
    requestAnimationFrame(frame);
  }

  function run() {
    set('running');
    last = performance.now();
    owed = 0;
    requestAnimationFrame(frame);
  }

  function over() {
    overAt = performance.now();
    const score = game.score();
    if (score && (game.counts?.() ?? true) && (!best || (game.lower ? score < best : score > best))) {
      best = score;
      try { localStorage.setItem(store, String(best)); } catch { /* not kept */ }
    }
    set('over', `${stage.dataset[game.result?.() ?? 'over']}: ${score}`, stage.dataset.again);
  }

  function pause() {
    if (state === 'running') set('paused', stage.dataset.paused, stage.dataset.goOn);
  }

  function go() {
    if (state === 'running' || (state === 'over' && performance.now() - overAt < RESTART_AFTER)) return;
    if (state === 'over') game.start();
    run();
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state === 'running') {
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      else if (!game.key(e.code, e.repeat)) return;
      e.preventDefault();
      return;
    }
    // Space and Enter stay with a focused link or menu; the veil is the game's own.
    const other = e.target.closest('a, button, summary, input');
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') && (!other || other === veil)) {
      e.preventDefault();
      if (!e.repeat) go();
    }
  });

  document.addEventListener('keyup', (e) => { if (state === 'running') game.release?.(e.code); });

  function at(e) {
    const box = canvas.getBoundingClientRect();
    return [(e.clientX - box.left) / scale, (e.clientY - box.top) / scale, performance.now()];
  }
  // Start again and the way out stand on the stage and are pressed like any button.
  const choice = (e) => e.target.closest('#choices a, #choices button');
  $('restart').addEventListener('click', () => { game.start(); show(); paint(); run(); });
  $('pause').addEventListener('click', pause);
  stage.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || choice(e)) return;
    e.preventDefault();
    if (e.button) {
      if (e.button === 2 && state === 'running') { const [x, y] = at(e); game.second?.(x, y); }
      return;
    }
    if (state !== 'running') { go(); return; }
    held = e.pointerId;
    try { stage.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
    game.pointer?.('down', ...at(e));
  });
  stage.addEventListener('pointermove', (e) => { if (e.pointerId === held) game.pointer?.('move', ...at(e)); });
  for (const end of ['pointerup', 'pointercancel']) {
    stage.addEventListener(end, (e) => {
      if (e.pointerId !== held) return;
      held = null;
      if (end === 'pointerup') game.pointer?.('up', ...at(e));
    });
  }
  veil.addEventListener('click', go);   // a screen reader's press has no pointer event before it
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  // iOS ignores touch-action for its double-tap zoom and text loupe inside a web view.
  stage.addEventListener('touchstart', (e) => { if (!choice(e)) e.preventDefault(); }, { passive: false });

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('pagehide', pause);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { colours = {}; paint(); });

  game.start();
  stage.dataset.state = state;
  show();
  new ResizeObserver(fit).observe(stage);
  fit();
  stage.game = game;   // tests/ui_check.py plays through this
}
