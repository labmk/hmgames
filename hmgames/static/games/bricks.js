/* Bricks: keep the ball in play, clear the wall. */
import { box, play, slider } from '../shell.js';

const W = 120, H = 160, COLS = 8, ROWS = 6, BW = W / COLS, BH = 6, TOP = 16, PADDLE = 26, PY = 148, R = 2.2;
let wall, x, ball, lives, points, level, stop;

const drag = slider((d) => { x = Math.max(PADDLE / 2, Math.min(W - PADDLE / 2, x + d)); }, 2.2);
const pace = () => Math.min(2.4, 1.25 + 0.15 * level + 0.004 * wall.filter((b) => !b).length);

function serve() { ball = { x, y: PY - R - 1, vx: 0.4, vy: -1 }; stop = 45; }
function build() { level++; wall = Array(COLS * ROWS).fill(1); serve(); }
function hit() {
  const c = Math.floor(ball.x / BW), r = Math.floor((ball.y - TOP) / BH), i = r * COLS + c;
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS || !wall[i]) return false;
  wall[i] = 0;
  points += 10 * (ROWS - r);
  return true;
}

play({
  size: () => ({ w: W, h: H }),
  start() { x = W / 2; lives = 3; points = 0; level = 0; build(); },
  score: () => points,
  step() {
    drag.step();
    if (stop) { stop--; ball.x = x; return false; }
    const n = Math.hypot(ball.vx, ball.vy), v = pace() / n / 2;
    for (let k = 0; k < 2; k++) {   // two half steps, each shorter than a brick is high
      ball.x += ball.vx * v;
      if (ball.x < R || ball.x > W - R) { ball.vx *= -1; ball.x = Math.max(R, Math.min(W - R, ball.x)); }
      if (hit()) ball.vx *= -1;
      ball.y += ball.vy * v;
      if (ball.y < R) { ball.vy = Math.abs(ball.vy); ball.y = R; }
      if (hit()) ball.vy *= -1;
      if (ball.vy > 0 && ball.y > PY - R && ball.y < PY + 4 && Math.abs(ball.x - x) < PADDLE / 2 + R) {
        const a = ((ball.x - x) / (PADDLE / 2 + R)) * 1.05;   // where it lands decides the angle
        ball.vx = Math.sin(a); ball.vy = -Math.cos(a); ball.y = PY - R;
      }
    }
    if (!wall.some(Boolean)) build();
    if (ball.y > H + R) { if (!--lives) return true; serve(); }
    return false;
  },
  key: drag.key, release: drag.release, pointer: drag.pointer,
  look: () => ({ x, ball, lives, level }),
  move(to) { x = Math.max(PADDLE / 2, Math.min(W - PADDLE / 2, to)); },
  draw(ctx, css) {
    ctx.fillStyle = css('--bg-sunken');
    ctx.fillRect(0, 0, W, H);
    wall.forEach((b, i) => {
      if (!b) return;
      const r = Math.floor(i / COLS);
      ctx.fillStyle = css(`--piece-${[5, 7, 2, 4, 1, 3][r]}`);
      box(ctx, (i % COLS) * BW + 0.5, TOP + r * BH + 0.5, BW - 1, BH - 1, 1);
    });
    ctx.fillStyle = css('--text');
    box(ctx, x - PADDLE / 2, PY, PADDLE, 4, 2);
    const dot = (cx, cy, r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); };
    dot(ball.x, ball.y, R);
    for (let i = 1; i < lives; i++) dot(W - 6 * i, 6, 1.8);
  },
});
