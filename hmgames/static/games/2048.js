/* 2048: slide everything one way; equal numbers join. */
import { ARROWS, box, play, swipes, word } from '../shell.js';

const C = 80, SLIDE = 7, POP = 7;   // cell in world units, ticks of the two movements
const TONES = [6, 1, 4, 2, 7, 5, 3];
let grid, points, moves, time, fresh, stuck;

const free = () => grid.flatMap((v, i) => (v ? [] : [i]));
function add() {
  const room = free();
  fresh = room[Math.floor(Math.random() * room.length)];
  grid[fresh] = Math.random() < 0.9 ? 2 : 4;
}
/** The four cells of line i, in the order they arrive at the edge the move goes to. */
const line = (i, dx, dy) => [0, 1, 2, 3].map((k) => (dx ? i * 4 + (dx < 0 ? k : 3 - k) : (dy < 0 ? k : 3 - k) * 4 + i));

function slide(dx, dy) {
  const next = Array(16).fill(0), went = [];
  let won = 0, moved = false;
  for (let i = 0; i < 4; i++) {
    const cells = line(i, dx, dy);
    let to = 0, open = false;   // open: the last placed number may still join
    for (const from of cells) {
      const v = grid[from];
      if (!v) continue;
      if (open && next[cells[to - 1]] === v) { next[cells[to - 1]] = 2 * v; won += 2 * v; open = false; }
      else { next[cells[to++]] = v; open = true; }
      went.push([v, from, cells[to - 1]]);
      moved ||= from !== cells[to - 1];
    }
  }
  return moved && { next, went, won };
}
function go(dx, dy) {
  const m = slide(dx, dy);
  if (!m || stuck) return;   // a swipe during the movement is taken at once: the board is already the new one
  grid = m.next; moves = m.went; points += m.won; time = 0;
  add();
}

play({
  size: () => ({ w: 4 * C, h: 4 * C }),
  start() { grid = Array(16).fill(0); points = 0; moves = []; time = SLIDE; stuck = 0; add(); add(); },
  score: () => points,
  step() {
    time++;
    if (free().length || Object.values(ARROWS).some((d) => slide(...d))) return false;
    return ++stuck > 50;
  },
  key(code, repeat) { if (!ARROWS[code]) return false; if (!repeat) go(...ARROWS[code]); return true; },
  pointer: swipes(C * 0.35, go, true),
  look: () => ({ grid }),
  set(cells) { grid = cells; moves = []; time = SLIDE; },
  draw(ctx, css) {
    ctx.fillStyle = css('--bg-hover');
    for (let i = 0; i < 16; i++) box(ctx, (i % 4) * C + 4, Math.floor(i / 4) * C + 4, C - 8, C - 8, 8);
    const tile = (v, x, y, s = 1) => {
      ctx.fillStyle = css(`--piece-${TONES[(Math.log2(v) - 1) % 7]}`);
      const a = (C - 8) * s;
      box(ctx, x * C + (C - a) / 2, y * C + (C - a) / 2, a, a, 8);
      ctx.fillStyle = css('--on-piece');
      word(ctx, v, (x + 0.5) * C, (y + 0.5) * C + 1, (v < 100 ? 34 : v < 1000 ? 28 : v < 10000 ? 22 : 18) * s);
    };
    if (time < SLIDE) {
      const k = time / SLIDE;
      for (const [v, a, b] of moves) tile(v, (a % 4) + ((b % 4) - (a % 4)) * k, Math.floor(a / 4) + (Math.floor(b / 4) - Math.floor(a / 4)) * k);
      return;
    }
    const pop = Math.min(1, 0.4 + (0.6 * (time - SLIDE)) / POP);
    grid.forEach((v, i) => v && tile(v, i % 4, Math.floor(i / 4), i === fresh ? pop : 1));
  },
});
