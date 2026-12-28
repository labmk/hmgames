/* Bird: one tap, one flap, through the gaps. */
import { box, play } from '../shell.js';

const W = 240, H = 320, GROUND = 300, X = 60, R = 9, PIPE = 40, GAP = 88, APART = 135;
let y, vy, pipes, passed, ticks, last;

function pipe(x) {
  // Never further from the last gap than a bird can climb on the way.
  const lo = Math.max(65, last - 78), hi = Math.min(GROUND - 65, last + 78);
  last = lo + Math.random() * (hi - lo);
  pipes.push({ x, gap: last, done: false });
}
const game = {
  size: () => ({ w: W, h: H }),
  start() { y = 140; vy = 0; pipes = []; passed = 0; ticks = 0; last = 150; pipe(W + 60); },
  score: () => passed,
  step() {
    ticks++;
    if (ticks < 2) game.flap();   // the tap that starts also flaps
    vy = Math.min(6, vy + 0.3);
    y = Math.max(R, y + vy);
    const speed = Math.min(2.6, 1.7 + passed / 60);
    for (const p of pipes) {
      p.x -= speed;
      if (!p.done && p.x + PIPE < X - R) { p.done = true; passed++; }
    }
    if (pipes[0].x < -PIPE) pipes.shift();
    if (pipes.at(-1).x < W + 60 - APART) pipe(pipes.at(-1).x + APART);
    return y > GROUND - R || pipes.some((p) => p.x < X + R - 2 && p.x + PIPE > X - R + 2 && Math.abs(y - p.gap) > GAP / 2 - R + 2);
  },
  flap() { vy = -5; },
  key(code, repeat) { if (code !== 'Space' && code !== 'ArrowUp') return false; if (!repeat) game.flap(); return true; },
  pointer(kind) { if (kind === 'down') game.flap(); },
  look: () => ({ y, vy, gap: pipes.find((p) => p.x + PIPE > X - R)?.gap }),
  draw(ctx, css) {
    ctx.fillStyle = css('--bg-sunken');
    ctx.fillRect(0, 0, W, GROUND);
    ctx.fillStyle = css('--piece-4');
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, GROUND); ctx.clip();
    for (const p of pipes) {
      const a = p.gap - GAP / 2, b = p.gap + GAP / 2;
      ctx.fillRect(p.x + 3, 0, PIPE - 6, a);
      ctx.fillRect(p.x + 3, b, PIPE - 6, GROUND - b);
      box(ctx, p.x, a - 14, PIPE, 14, 3);
      box(ctx, p.x, b, PIPE, 14, 3);
    }
    ctx.restore();
    ctx.fillStyle = css('--border-strong');
    ctx.fillRect(0, GROUND, W, 2);
    ctx.save();
    ctx.translate(X, y);
    ctx.rotate(Math.max(-0.4, Math.min(0.9, vy * 0.12)));
    const oval = (cx, cy, a, b, c) => { ctx.fillStyle = css(c); ctx.beginPath(); ctx.ellipse(cx, cy, a, b, 0, 0, 7); ctx.fill(); };
    oval(0, 0, 12, 9.5, '--yellow');
    oval(12, 2, 5, 2.8, '--piece-5');
    oval(-5, vy < 0 ? 3 : -2, 6, 4, '--piece-7');
    oval(5, -3.5, 3, 3, '--bg-raised');
    oval(6, -3.5, 1.4, 1.4, '--text');
    ctx.restore();
  },
};
play(game);
