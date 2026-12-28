/* Aliens: they come down in rows; the ship fires by itself. */
import { play, slider, sprite } from '../shell.js';

const W = 160, H = 200, COLS = 7, ROWS = 4, DX = 18, DY = 15, SHIP = 190, SIZE = 11;
const KINDS = [
  ['...#####...', '..#######..', '.##.###.##.', '.#########.', '...#.#.#...', '..#.....#..', '.#.......#.'],
  ['.#.......#.', '..#.....#..', '.#########.', '##..###..##', '###########', '#.#######.#', '...##.##...'],
];
const CRAFT = ['.....#.....', '....###....', '....###....', '.#########.', '###########', '###########'];
let x, foes, ox, oy, way, shots, bombs, lives, safe, points, wave, ticks, flash;

const drag = slider((d) => { x = Math.max(7, Math.min(W - 7, x + d)); }, 2);
const place = (f) => [ox + f.c * DX, oy + f.r * DY];   // the left top corner of its picture

function come() {
  wave++;
  foes = Array.from({ length: COLS * ROWS }, (_, i) => ({ c: i % COLS, r: Math.floor(i / COLS) }));
  ox = 10; oy = 14 + Math.min(wave - 1, 4) * 6; way = 1; shots = []; bombs = [];
}
play({
  size: () => ({ w: W, h: H }),
  start() { x = W / 2; lives = 3; safe = 0; points = 0; wave = 0; ticks = 0; flash = []; come(); },
  score: () => points,
  step() {
    ticks++;
    drag.step();
    if (safe) safe--;
    if (ticks % 24 === 0) shots.push({ x, y: SHIP - 6 });
    ox += way * Math.min(1.4, 0.18 + 0.05 * wave + 0.018 * (COLS * ROWS - foes.length));
    const cols = foes.map((f) => f.c);
    if ((way > 0 && ox + Math.max(...cols) * DX > W - SIZE - 3) || (way < 0 && ox + Math.min(...cols) * DX < 3)) { way *= -1; oy += 5; }
    for (const s of shots) {
      s.y -= 3.2;
      const hit = foes.findIndex((f) => { const [a, b] = place(f); return s.x > a - 1 && s.x < a + SIZE + 1 && s.y > b && s.y < b + 8; });
      if (hit < 0) continue;
      points += 10 * (ROWS - foes[hit].r);
      flash.push({ at: place(foes[hit]), left: 8 });
      foes.splice(hit, 1);
      s.y = -9;
    }
    shots = shots.filter((s) => s.y > 0);
    flash = flash.filter((f) => --f.left);
    if (!foes.length) { come(); return false; }
    if (Math.random() < Math.min(0.035, 0.01 + 0.003 * wave)) {
      const f = foes[Math.floor(Math.random() * foes.length)], [a, b] = place(f);
      bombs.push({ x: a + SIZE / 2, y: b + 8 });
    }
    for (const b of bombs) b.y += 1.2;
    if (!safe && bombs.some((b) => Math.abs(b.x - x) < 6 && b.y > SHIP - 6 && b.y < SHIP + 2)) {
      if (!--lives) return true;
      safe = 100; bombs = [];
    }
    bombs = bombs.filter((b) => b.y < H);
    return foes.some((f) => place(f)[1] > SHIP - 14);
  },
  key: drag.key, release: drag.release, pointer: drag.pointer,
  look: () => ({ x, foes: foes.map(place), bombs, lives, wave }),
  move(to) { x = Math.max(7, Math.min(W - 7, to)); },
  draw(ctx, css) {
    ctx.fillStyle = css('--bg-sunken');
    ctx.fillRect(0, 0, W, H);
    for (const f of foes) {
      ctx.fillStyle = css(`--piece-${[5, 3, 1, 4][f.r]}`);
      sprite(ctx, KINDS[(f.r + Math.floor(ticks / 30)) % 2], ...place(f), 1);
    }
    ctx.fillStyle = css('--piece-2');
    for (const f of flash) { ctx.beginPath(); ctx.arc(f.at[0] + SIZE / 2, f.at[1] + 4, 9 - f.left, 0, 7); ctx.fill(); }
    for (const s of shots) ctx.fillRect(s.x - 0.7, s.y - 4, 1.4, 5);
    ctx.fillStyle = css('--piece-5');
    for (const b of bombs) { ctx.beginPath(); ctx.arc(b.x, b.y, 1.7, 0, 7); ctx.fill(); }
    ctx.fillStyle = css('--text');
    if (safe % 16 < 8) sprite(ctx, CRAFT, x - SIZE / 2, SHIP - 5, 1);
    for (let i = 1; i < lives; i++) sprite(ctx, CRAFT, W - 9 * i, 3, 0.6);
  },
});
