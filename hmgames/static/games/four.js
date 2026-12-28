/* Four in a row: against the computer, or two people on one screen. */
import { play, taps } from '../shell.js';

const W = 7, H = 6, C = 40, DEPTH = 4;   // how many discs ahead the computer looks
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const LINES = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
  if (x + 3 * dx < W && y + 3 * dy < H && y + 3 * dy >= 0) LINES.push([0, 1, 2, 3].map((k) => (y + k * dy) * W + x + k * dx));
}
let board, turn, players = 1, streak = 0, falling, think, end, four, rest, cursor;

const spot = (c) => { for (let y = H - 1; y >= 0; y--) if (!board[y * W + c]) return y * W + c; return -1; };
const row4 = () => LINES.find((l) => board[l[0]] && l.every((i) => board[i] === board[l[0]]));

function worth() {   // for disc 2
  let sum = 0;
  for (const l of LINES) {
    let a = 0, b = 0;
    for (const i of l) { if (board[i] === 1) a++; else if (board[i] === 2) b++; }
    if (!a) sum += b * b; else if (!b) sum -= a * a;
  }
  return sum;
}
function search(who, depth, lo, hi) {   // the value for `who`, who moves now
  if (row4()) return -10000 - depth;
  if (!board.includes(0)) return 0;
  if (!depth) return who === 2 ? worth() : -worth();
  for (const c of ORDER) {
    const i = spot(c);
    if (i < 0) continue;
    board[i] = who;
    const v = -search(3 - who, depth - 1, -hi, -lo);
    board[i] = 0;
    if (v >= hi) return v;
    lo = Math.max(lo, v);
  }
  return lo;
}
function choose() {
  let best = -Infinity, pick = -1;
  for (const c of ORDER) {
    const i = spot(c);
    if (i < 0) continue;
    board[i] = 2;
    const v = -search(1, DEPTH - 1, -Infinity, Infinity) + Math.random();   // no two games alike
    board[i] = 0;
    if (v > best) { best = v; pick = c; }
  }
  return pick;
}
function put(c) {
  const i = spot(c);
  if (i < 0 || falling || end) return;
  falling = { i, y: 0, v: 0.05 };
}
function landed() {
  board[falling.i] = turn;
  falling = null;
  four = row4();
  if (!four && board.includes(0)) { turn = 3 - turn; think = 20; return; }
  end = !four ? 'draw' : players === 2 ? (turn === 1 ? 'red' : 'yellow') : turn === 1 ? 'won' : 'over';
  if (end === 'won') streak++;
}
const mine = () => players === 2 || turn === 1;
const swap = (n) => { if (board.every((v) => !v) && !falling && turn === 1) players = n; };

play({
  size: () => ({ w: W * C, h: (H + 1) * C }),
  start() {
    if (end === 'over') streak = 0;   // here and not at the loss, so the result still shows what was reached
    board = Array(W * H).fill(0); turn = 1; falling = null; end = null; four = null; rest = 0; think = 0; cursor = -1;
  },
  score: () => (players === 1 ? streak : 0),
  result: () => end ?? 'over',
  step() {
    if (falling) {
      falling.v += 0.02;
      falling.y += falling.v;
      if (falling.y >= Math.floor(falling.i / W) + 1) landed();
      return false;
    }
    if (end) return ++rest > 60;
    if (!mine() && !think--) put(choose());
    return false;
  },
  pointer: taps(C / 2, (x, y) => {
    cursor = -1;
    if (y < C && board.every((v) => !v) && !falling) { swap(3 - players); return; }
    const c = Math.floor(x / C);
    if (mine() && c >= 0 && c < W) put(c);
  }),
  key(code, repeat) {
    if (code === 'Digit1' || code === 'Digit2') swap(Number(code.at(-1)));
    else if (code === 'ArrowLeft' || code === 'ArrowRight') cursor = cursor < 0 ? 3 : Math.max(0, Math.min(W - 1, cursor + (code === 'ArrowRight' ? 1 : -1)));
    else if (code === 'Space' || code === 'ArrowDown') { if (!repeat && cursor >= 0 && mine()) put(cursor); }
    else return false;
    return true;
  },
  look: () => ({ board, turn, players, end, busy: Boolean(falling) || (!mine() && !end) }),
  set(cells) { board = cells; },
  draw(ctx, css) {
    const tone = (who) => css(who === 1 ? '--piece-5' : '--yellow');
    const disc = (x, y, r = 16) => { ctx.beginPath(); ctx.arc((x + 0.5) * C, (y + 0.5) * C, r, 0, 7); ctx.fill(); };
    ctx.fillStyle = css('--piece-6');
    ctx.fillRect(0, C, W * C, H * C);
    board.forEach((v, i) => { ctx.fillStyle = v ? tone(v) : css('--bg'); disc(i % W, Math.floor(i / W) + 1); });
    if (falling) { ctx.fillStyle = tone(turn); disc(falling.i % W, Math.min(falling.y, Math.floor(falling.i / W) + 1)); }
    if (four) { ctx.fillStyle = css('--on-piece'); for (const i of four) disc(i % W, Math.floor(i / W) + 1, 5); }
    if (cursor >= 0 && !falling && !end) { ctx.fillStyle = tone(turn); disc(cursor, 0); return; }
    // Who plays: one or two people on the top row, the one to move in full colour.
    for (let p = 1; p <= players; p++) {
      const cx = (W * C) / 2 + (players === 2 ? (p === 1 ? -20 : 20) : 0);
      ctx.fillStyle = tone(p);
      ctx.globalAlpha = p === turn && !end ? 1 : 0.35;
      ctx.beginPath(); ctx.arc(cx, 13, 6.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, 34, 12, Math.PI, 0); ctx.fill();
      ctx.globalAlpha = 1;
    }
  },
});
