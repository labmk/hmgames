/* Blocks: seven falling shapes, full rows vanish. One world unit is one cell. */
import { play } from '../shell.js';

const W = 10, H = 20, TOP = 3;   // the strip above the board shows the next shape
const LOCK = 30;                 // ticks a landed shape may still be moved
const ROWS = [0, 100, 300, 500, 800];
// Cells in a square box of n, turned by rotating the box.
const SHAPES = [
  { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];

let board, bag, piece, next, points, lines, fall, rest, resets, finger, born = 0;

const free = (cells, x, y) => cells.every(([cx, cy]) =>
  cx + x >= 0 && cx + x < W && cy + y < H && (cy + y < 0 || !board[cy + y][cx + x]));
const level = () => 1 + Math.floor(lines / 10);
const pace = () => Math.max(2, Math.round(48 * 0.82 ** (level() - 1)));   // ticks per row

function draw7() {
  if (!bag.length) {   // each shape once in every seven
    bag = [0, 1, 2, 3, 4, 5, 6];
    for (let i = 6; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  }
  return bag.pop();
}

function spawn() {
  const s = SHAPES[next];
  piece = { kind: next, n: s.n, cells: s.cells, x: Math.floor((W - s.n) / 2), y: next === 0 ? -1 : 0, id: ++born };
  next = draw7();
  fall = rest = resets = 0;
  return free(piece.cells, piece.x, piece.y);
}

function shift(dx, dy) {
  if (!free(piece.cells, piece.x + dx, piece.y + dy)) return false;
  piece.x += dx;
  piece.y += dy;
  // A moved shape gets its landing time back, but not for ever.
  if (dy || resets++ < 15) rest = 0;
  return true;
}

function turn() {
  const cells = piece.cells.map(([x, y]) => [piece.n - 1 - y, x]);
  for (const [dx, dy] of KICKS) {
    if (!free(cells, piece.x + dx, piece.y + dy)) continue;
    piece.cells = cells;
    piece.x += dx;
    piece.y += dy;
    if (resets++ < 15) rest = 0;
    return;
  }
}

function soft() { if (shift(0, 1)) { points++; fall = 0; } }

/** Fixes the shape, clears rows, brings the next. True when there is no room for it. */
function lock() {
  for (const [cx, cy] of piece.cells) {
    if (cy + piece.y < 0) return true;
    board[cy + piece.y][cx + piece.x] = piece.kind + 1;
  }
  const left = board.filter((row) => row.some((c) => !c));
  const gone = H - left.length;
  points += ROWS[gone] * level();
  lines += gone;
  board = [...Array.from({ length: gone }, () => Array(W).fill(0)), ...left];
  return !spawn();
}

function drop() {
  while (shift(0, 1)) points += 2;
  rest = LOCK;   // the next tick locks it
}

const game = {
  size: () => ({ w: W, h: H + TOP }),
  start() {
    board = Array.from({ length: H }, () => Array(W).fill(0));
    bag = [];
    points = lines = 0;
    finger = null;
    next = draw7();
    spawn();
  },
  score: () => points,
  step() {
    if (!free(piece.cells, piece.x, piece.y + 1)) return ++rest > LOCK && lock();
    if (++fall >= pace()) { fall = 0; shift(0, 1); }
    return false;
  },
  key(code, repeat) {
    if (code === 'ArrowLeft') shift(-1, 0);
    else if (code === 'ArrowRight') shift(1, 0);
    else if (code === 'ArrowDown') soft();
    else if (code === 'ArrowUp' || code === 'KeyX') { if (!repeat) turn(); }
    else if (code === 'Space') { if (!repeat) drop(); }
    else return false;
    return true;
  },
  pointer(kind, x, y, t) {
    if (kind === 'down') { finger = { x, y, y0: y, x0: x, t, id: piece.id, moved: false }; return; }
    // One gesture moves one shape: a finger still down when it lands must not push the next.
    if (!finger || finger.id !== piece.id) { finger = null; return; }
    if (kind === 'move') {
      while (Math.abs(x - finger.x) >= 1) {
        const d = Math.sign(x - finger.x);
        shift(d, 0);
        finger.x += d;
        finger.moved = true;
      }
      while (y - finger.y >= 1) { soft(); finger.y++; finger.moved = true; }
      return;
    }
    const dx = Math.abs(x - finger.x0), dy = y - finger.y0, ms = t - finger.t;
    if (dy > 2 && dy > 2 * dx && ms < 250) drop();
    else if (!finger.moved && dx < 1 && Math.abs(dy) < 1) turn();
    finger = null;
  },
  look: () => ({ board, piece, lines, next }),
  draw(ctx, css) {
    const cell = (x, y, kind, ghost) => {
      if (y < 0) return;
      ctx.fillStyle = ctx.strokeStyle = css(`--piece-${kind}`);
      if (ghost) { ctx.lineWidth = 0.08; ctx.strokeRect(x + 0.12, y + TOP + 0.12, 0.76, 0.76); }
      else ctx.fillRect(x + 0.04, y + TOP + 0.04, 0.92, 0.92);
    };
    ctx.fillStyle = css('--bg-sunken');
    ctx.fillRect(0, TOP, W, H);
    ctx.fillStyle = css('--border');
    for (let x = 1; x < W; x++) ctx.fillRect(x - 0.015, TOP, 0.03, H);
    board.forEach((row, y) => row.forEach((c, x) => c && cell(x, y, c)));
    let down = 0;
    while (free(piece.cells, piece.x, piece.y + down + 1)) down++;
    for (const [cx, cy] of piece.cells) if (down) cell(cx + piece.x, cy + piece.y + down, piece.kind + 1, true);
    for (const [cx, cy] of piece.cells) cell(cx + piece.x, cy + piece.y, piece.kind + 1);
    const s = SHAPES[next];
    ctx.fillStyle = css(`--piece-${next + 1}`);
    const dy = next === 0 ? 0.2 : 0.7;
    for (const [cx, cy] of s.cells) {
      ctx.fillRect((W - s.n * 0.8) / 2 + cx * 0.8 + 0.03, dy + cy * 0.8 + 0.03, 0.74, 0.74);
    }
  },
};
play(game);
