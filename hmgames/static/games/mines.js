/* Mines: open every cell that has no mine. The first one opened is always free, with everything around it. */
import { ARROWS, box, play, word } from '../shell.js';

const W = 9, H = 12, MINES = 16, C = 40, HOLD = 22;   // ticks until a press becomes a flag
const TONES = [0, 1, 4, 5, 3, 7, 6, 2, 5];
let mine, open, flag, ticks, end, press, cursor;

const around = (i) => {
  const x = i % W, y = Math.floor(i / W), out = [];
  for (let b = Math.max(0, y - 1); b <= Math.min(H - 1, y + 1); b++) {
    for (let a = Math.max(0, x - 1); a <= Math.min(W - 1, x + 1); a++) if (b * W + a !== i) out.push(b * W + a);
  }
  return out;
};
const near = (i) => around(i).filter((j) => mine[j]).length;

function lay(first) {
  const kept = new Set([first, ...around(first)]);
  const room = [...Array(W * H).keys()].filter((i) => !kept.has(i));
  mine = Array(W * H).fill(false);
  for (let n = 0; n < MINES; n++) mine[room.splice(Math.floor(Math.random() * room.length), 1)[0]] = true;
}
function dig(i) {
  if (end || flag[i] || open[i]) return;
  if (!mine) lay(i);
  if (mine[i]) { open[i] = true; end = 'over'; return; }
  const todo = [i];
  while (todo.length) {
    const j = todo.pop();
    if (open[j] || flag[j]) continue;
    open[j] = true;
    if (!near(j)) todo.push(...around(j));
  }
  if (open.filter(Boolean).length === W * H - MINES) end = 'won';
}
function mark(i) { if (!end && !open[i]) flag[i] = !flag[i]; }
const at = (x, y) => (x >= 0 && x < W * C && y >= C && y < (H + 1) * C ? (Math.floor(y / C) - 1) * W + Math.floor(x / C) : -1);
let rest = 0;

const game = {
  lower: true,
  size: () => ({ w: W * C, h: (H + 1) * C }),
  start() { mine = null; open = Array(W * H).fill(false); flag = [...open]; ticks = 0; end = null; press = null; cursor = -1; rest = 0; },
  score: () => Math.ceil(ticks / 60),
  result: () => end ?? 'over',
  counts: () => end === 'won',
  step() {
    if (end) return ++rest > 70;   // time to see where the mines were
    if (mine) ticks++;
    if (press && ++press.held === HOLD) { mark(press.i); press = null; }
    return false;
  },
  pointer(kind, x, y) {
    const i = at(x, y);
    if (kind === 'down') { press = i < 0 ? null : { i, held: 0 }; cursor = -1; }
    else if (!press || i !== press.i) press = null;
    else if (kind === 'up') { dig(i); press = null; }
  },
  release(code) { if (!code) press = null; },
  second(x, y) { const i = at(x, y); if (i >= 0) mark(i); },
  key(code, repeat) {
    if (ARROWS[code]) {
      if (cursor < 0) { cursor = Math.floor(H / 2) * W + Math.floor(W / 2); return true; }
      const [dx, dy] = ARROWS[code], x = (cursor % W) + dx, y = Math.floor(cursor / W) + dy;
      if (x >= 0 && x < W && y >= 0 && y < H) cursor = y * W + x;
    } else if (code === 'Space' || code === 'Enter') { if (!repeat && cursor >= 0) dig(cursor); }
    else if (code === 'KeyF') { if (!repeat && cursor >= 0) mark(cursor); }
    else return false;
    return true;
  },
  look: () => ({ mine, open, flag, end }),
  draw(ctx, css) {
    const bomb = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    const pennant = (x, y) => {
      ctx.fillStyle = css('--piece-5');
      ctx.beginPath(); ctx.moveTo(x - 5, y - 11); ctx.lineTo(x + 10, y - 5); ctx.lineTo(x - 5, y + 1); ctx.fill();
      ctx.fillStyle = css('--text'); ctx.fillRect(x - 7, y - 11, 2, 22);
    };
    pennant((W * C) / 2 - 18, C / 2);
    word(ctx, MINES - flag.filter(Boolean).length, (W * C) / 2 + 14, C / 2 + 1, 20);
    open.forEach((o, i) => {
      const x = (i % W) * C, y = (Math.floor(i / W) + 1) * C, shown = end && mine[i];
      ctx.fillStyle = css(o && mine[i] ? '--piece-5' : o ? '--bg-sunken' : '--border-strong');
      box(ctx, x + 1.5, y + 1.5, C - 3, C - 3, 5);
      if (shown && !flag[i]) { ctx.fillStyle = css('--text'); bomb(x + C / 2, y + C / 2, 9); }
      else if (flag[i]) pennant(x + C / 2, y + C / 2);
      else if (o && near(i)) { ctx.fillStyle = css(`--piece-${TONES[near(i)]}`); word(ctx, near(i), x + C / 2, y + C / 2 + 1, 23); }
      if (i === cursor) { ctx.strokeStyle = css('--accent'); ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, C - 4, C - 4); }
    });
  },
};
play(game);
