/* The Game Boy page: runs static/retro/binjgb.{js,wasm} on the canvas, with a pad on the screen, keys,
 * sound and what the cartridge itself saves.
 *
 * The stage's data-rom names the game file. Without one it is the shelf: the person's own cartridge files,
 * read on this device and kept in this browser's IndexedDB. They are never sent anywhere.
 */
const CPU = 4194304, FRAME = 1, SOUND = 2, UNTIL = 4;     // binjgb's clock and events
const SAMPLES = 2048, AHEAD = 0.08;                       // sound: frames per piece, seconds of lead
const PALETTE = 79, CURVE = 2;                            // the colours binjgb picks for a grey game; a Color game brings its own
const MOST = 8 << 20;                                     // the largest cartridge there is
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyC: 'A', Space: 'A',
  KeyX: 'B', Enter: 'start', ShiftLeft: 'select', ShiftRight: 'select' };   // C and X: the same place on every layout
const BUTTONS = ['up', 'down', 'left', 'right', 'A', 'B', 'start', 'select'];

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('canvas'), veil = $('veil'), pad = $('pad'), shelf = $('shelf'), sound = $('sound');
const ctx = canvas.getContext('2d');
const app = document.body.dataset.app;
// Named after the install, `<app>:` as the contract asks: a second install on the same host keeps its own.
const SHELF = `${app}:retro`, SOUND_KEY = `${app}:sound`;

/* ---- what is kept: the cartridges and their saves ---- */

const db = new Promise((done, failed) => {
  const r = indexedDB.open(SHELF, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('roms', { keyPath: 'id' }); r.result.createObjectStore('saves'); };
  r.onsuccess = () => done(r.result);
  r.onerror = () => failed(r.error);
});
db.catch(() => {});   // a private window: games run, nothing is kept

async function kept(store, mode, ask) {
  const t = (await db).transaction(store, mode);
  const r = ask(t.objectStore(store));
  return new Promise((done, failed) => {
    t.oncomplete = () => done(r.result);
    t.onabort = t.onerror = () => failed(t.error);
  });
}

/* ---- one running game ---- */

let gb = null;            // {m, e, id}: the module, its emulator, the name its save is under
let state = 'ready', last = 0, over = 0, dirty = false, audio = null, gain = null, playAt = 0, cartridge = null;
const held = new Map();   // finger or key -> the buttons it presses

const bytes = (at, size) => new Uint8Array(gb.m.HEAP8.buffer, at, size);

function saveFile(use) {
  const f = gb.m._ext_ram_file_data_new(gb.e);
  const out = use(f, bytes(gb.m._get_file_data_ptr(f), gb.m._get_file_data_size(f)));
  gb.m._file_data_delete(f);
  gb.m._free(f);
  return out;
}

function keep() {
  if (!gb || !dirty) return;
  dirty = false;
  const ram = saveFile((f, b) => { gb.m._emulator_write_ext_ram(gb.e, f); return b.slice(); });
  if (ram.length) kept('saves', 'readwrite', (s) => s.put(ram, gb.id)).catch(() => {});
}

function insert(m, rom, id, save) {
  const size = Math.max(0x8000, (rom.length + 0x7fff) & ~0x7fff);
  const at = m._malloc(size);
  if (!at) throw new Error('no room');
  new Uint8Array(m.HEAP8.buffer, at, size).fill(0).set(rom);
  const e = m._emulator_new_simple(at, size, audio.sampleRate, SAMPLES, CURVE);
  if (!e) throw new Error('not a game this emulator runs');
  gb = { m, e, id };
  m._emulator_set_builtin_palette(e, PALETTE);
  m._emulator_set_default_joypad_callback(e, m._joypad_new());   // without it the emulator reads no buttons
  if (save) saveFile((f, b) => { if (b.length === save.length) { b.set(save); m._emulator_read_ext_ram(e, f); } });
}

function hear() {
  const now = audio.currentTime;
  if (playAt < now) playAt = now + AHEAD;
  if (playAt > now + 0.3) return;   // the screen runs faster than the sound card: drop a piece, not the pace
  const from = bytes(gb.m._get_audio_buffer_ptr(gb.e), SAMPLES * 2);
  const piece = audio.createBuffer(2, SAMPLES, audio.sampleRate);
  for (const side of [0, 1]) {
    const to = piece.getChannelData(side);
    for (let i = 0; i < SAMPLES; i++) to[i] = from[2 * i + side] / 255;
  }
  const source = audio.createBufferSource();
  source.buffer = piece;
  source.connect(gain);
  source.start(playAt);
  playAt += piece.duration;
}

function run(seconds) {
  const { m, e } = gb;
  const until = m._emulator_get_ticks_f64(e) + seconds * CPU - over;
  for (let event = 0; !(event & UNTIL);) {
    event = m._emulator_run_until_f64(e, until);
    if ((event & SOUND) && audio.state === 'running') hear();
  }
  over = m._emulator_get_ticks_f64(e) - until;
  if (m._emulator_was_ext_ram_updated(e)) dirty = true;
}

function paint() {
  const pixels = bytes(gb.m._get_frame_buffer_ptr(gb.e), 160 * 144 * 4);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), 160, 144), 0, 0);
}

function frame(now) {
  if (state !== 'running') return;
  try {
    run(Math.min(Math.max(now - last, 0) / 1000, 5 / 60));
    paint();
  } catch { broken(); return; }
  last = now;
  requestAnimationFrame(frame);
}

/* ---- start, pause ---- */

function set(next, action) {
  state = next;
  stage.dataset.state = next;
  veil.hidden = next === 'running';
  if (action) $('veil-action').textContent = action;
}

function broken() {
  gb = null;
  cartridge = null;
  set('broken', stage.dataset.broken);
  if (shelf) { stage.hidden = true; shelf.hidden = false; say(stage.dataset.broken); }
}

function pause() {
  if (state !== 'running') return;
  held.clear();
  press();
  keep();
  audio.suspend();
  $('veil-title').textContent = stage.dataset.paused;
  set('paused', stage.dataset.goOn);
}

async function rom() {
  if (cartridge) return cartridge;
  const r = await fetch(stage.dataset.rom);
  if (!r.ok) throw new Error(r.status);
  return { id: stage.dataset.game, data: new Uint8Array(await r.arrayBuffer()) };
}

async function go() {
  if (state === 'running' || state === 'loading' || state === 'broken') return;
  // Before the first await: a browser lets sound start only inside the tap itself.
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.connect(audio.destination);
    loud(loudness());
  }
  audio.resume();
  if (!gb) {
    set('loading', stage.dataset.loading);
    try {
      const [m, game] = await Promise.all([Binjgb(), rom()]);
      const save = await kept('saves', 'readonly', (s) => s.get(game.id)).catch(() => null);
      insert(m, game.data, game.id, save);
    } catch { broken(); return; }
    setInterval(keep, 1000);
  }
  set('running');
  canvas.focus({ preventScroll: true });
  last = performance.now();
  requestAnimationFrame(frame);
}

function loudness() { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } }
function loud(on) {
  if (gain) gain.gain.value = on ? 0.5 : 0;
  sound.setAttribute('aria-pressed', String(on));
}
sound.addEventListener('click', () => {
  const on = sound.getAttribute('aria-pressed') !== 'true';
  try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* for this visit */ }
  loud(on);
  if (state === 'running') canvas.focus({ preventScroll: true });
});
loud(loudness());

veil.addEventListener('click', go);
$('pause').addEventListener('click', pause);
window.addEventListener('blur', pause);
window.addEventListener('pagehide', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---- buttons: any number of fingers and keys at once ---- */

function press() {
  const down = new Set([...held.values()].flat());
  for (const b of BUTTONS) {
    if (gb) gb.m[`_set_joyp_${b}`](gb.e, down.has(b));
    pad.querySelector(`[data-key="${b}"]`)?.classList.toggle('down', down.has(b));
  }
}

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || stage.hidden) return;
  if (state === 'running') {
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pause(); return; }
    if (!KEYS[e.code] || (e.target.closest('a, button, summary') && (e.code === 'Space' || e.code === 'Enter'))) return;
    e.preventDefault();
    held.set(e.code, [KEYS[e.code]]);
    press();
    return;
  }
  const other = e.target.closest('a, button, summary, input');
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && (!other || other === veil)) { e.preventDefault(); go(); }
});
document.addEventListener('keyup', (e) => { if (held.delete(e.code)) press(); });

/** The cross gives one or two directions by the angle from its middle, also for a finger that slid off it. */
function cross(e) {
  const b = $('cross').getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
  const far = Math.hypot(x, y);
  if (far < 0.1) return [];
  return [x < -far * 0.45 && 'left', x > far * 0.45 && 'right', y < -far * 0.45 && 'up', y > far * 0.45 && 'down'].filter(Boolean);
}
function button(e) {
  const key = document.elementFromPoint(e.clientX, e.clientY)?.closest('#pad [data-key]')?.dataset.key;
  return key && !['up', 'down', 'left', 'right'].includes(key) ? [key] : [];
}
const fingers = new Map();   // finger -> cross or button, whichever it came down on
pad.addEventListener('pointerdown', (e) => {
  if (state !== 'running') return;
  e.preventDefault();
  fingers.set(e.pointerId, e.target.closest('#cross') ? cross : button);
  try { pad.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
  held.set(e.pointerId, fingers.get(e.pointerId)(e));
  press();
});
pad.addEventListener('pointermove', (e) => {
  if (!held.has(e.pointerId)) return;
  held.set(e.pointerId, fingers.get(e.pointerId)(e));
  press();
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  pad.addEventListener(end, (e) => { fingers.delete(e.pointerId); if (held.delete(e.pointerId)) press(); });
}
pad.addEventListener('click', () => { if (state !== 'running') go(); });   // Start on the pad also starts
pad.addEventListener('contextmenu', (e) => e.preventDefault());
// iOS ignores touch-action for its double-tap zoom and text loupe inside a web view.
pad.addEventListener('touchstart', (e) => { if (state === 'running') e.preventDefault(); }, { passive: false });

/* ---- the shelf ---- */

function say(text) { $('shelf-note').textContent = text; }

/** The header's own checksum, so a picture or a zip is refused before the emulator sees it. */
function isGame(b) {
  if (b.length < 0x8000 || b.length > MOST) return false;
  let sum = 0;
  for (let i = 0x134; i < 0x14d; i++) sum = (sum - b[i] - 1) & 255;
  return sum === b[0x14d];
}

async function stock() {
  const all = await kept('roms', 'readonly', (s) => s.getAll()).catch(() => []);
  all.sort((a, b) => a.name.localeCompare(b.name));
  $('shelf-list').replaceChildren(...all.map((c) => {
    const li = document.createElement('li'), start = document.createElement('button'), gone = document.createElement('button');
    start.type = gone.type = 'button';
    start.className = 'btn start';
    start.textContent = c.name;
    start.addEventListener('click', () => take(c));
    gone.className = 'btn';
    gone.textContent = shelf.dataset.remove;
    gone.setAttribute('aria-label', `${shelf.dataset.remove}: ${c.name}`);
    gone.addEventListener('click', async () => {   // twice: it takes the save along, and a web view shows no confirm()
      if (!gone.dataset.sure) { gone.dataset.sure = '1'; gone.textContent = shelf.dataset.sure; gone.removeAttribute('aria-label'); return; }
      await kept('roms', 'readwrite', (s) => s.delete(c.id));
      await kept('saves', 'readwrite', (s) => s.delete(c.id));
      stock();
    });
    li.append(start, gone);
    return li;
  }));
}

function take(c) {
  cartridge = c;
  say('');
  shelf.hidden = true;
  stage.hidden = false;
  state = 'ready';
  $('veil-title').textContent = c.name;
  go();
}

if (shelf) {
  $('shelf-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const data = file.size <= MOST ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
    e.target.value = '';
    if (!isGame(data)) { say(shelf.dataset.wrong); return; }
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    const id = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
    try {
      await kept('roms', 'readwrite', (s) => s.put({ id, name: file.name.replace(/\.\w+$/, ''), data }));
      say('');
    } catch { say(shelf.dataset.full); }
    stock();
  });
  stock();
}

stage.dataset.state = state;
stage.retro = { run, paint, keep, ram: () => saveFile((f, b) => { gb.m._emulator_write_ext_ram(gb.e, f); return b.slice(); }),
  touch: () => { dirty = true; }, down: () => [...held.values()].flat() };   // tests/ui_check.py looks through this
