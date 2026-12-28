/* Snake: steer, eat, grow. */
import { ARROWS, box, play, swipes } from '../shell.js';

const N = 17;
let body, turns, dir, food, wait;

function feed() {
  do food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)];
  while (body.some(([x, y]) => x === food[0] && y === food[1]));
}
function steer(dx, dy) {
  const [lx, ly] = turns.at(-1) ?? dir;
  if (dx === lx || dy === ly) return;   // the same line: nothing to turn, and back is itself
  if (turns.length < 2) turns.push([dx, dy]);
}
const finger = swipes(0.7, steer);

play({
  size: () => ({ w: N, h: N }),
  start() { body = [[5, 8], [4, 8], [3, 8]]; dir = [1, 0]; turns = []; wait = 0; food = [11, 8]; },
  score: () => body.length - 3,
  step() {
    if (++wait < Math.max(5, 10 - body.length / 10)) return false;
    wait = 0;
    dir = turns.shift() ?? dir;
    const head = [body[0][0] + dir[0], body[0][1] + dir[1]];
    const ate = head[0] === food[0] && head[1] === food[1];
    if (!ate) body.pop();   // first, so the head may follow the tail
    if (head.some((v) => v < 0 || v >= N) || body.some(([x, y]) => x === head[0] && y === head[1])) return true;
    body.unshift(head);
    if (body.length === N * N) return true;
    if (ate) feed();
    return false;
  },
  key(code) { if (!ARROWS[code]) return false; steer(...ARROWS[code]); return true; },
  pointer: finger,
  look: () => ({ body, food, dir }),
  draw(ctx, css) {
    ctx.fillStyle = css('--bg-sunken');
    ctx.fillRect(0, 0, N, N);
    ctx.fillStyle = css('--piece-5');
    ctx.beginPath(); ctx.arc(food[0] + 0.5, food[1] + 0.5, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = css('--piece-4');
    body.forEach(([x, y], i) => {
      box(ctx, x + 0.06, y + 0.06, 0.88, 0.88, 0.25);
      const n = body[i + 1];
      if (n) ctx.fillRect(Math.min(x, n[0]) + (x === n[0] ? 0.06 : 0.5), Math.min(y, n[1]) + (y === n[1] ? 0.06 : 0.5), x === n[0] ? 0.88 : 1, y === n[1] ? 0.88 : 1);
    });
    ctx.fillStyle = css('--bg');
    const [hx, hy] = body[0], [dx, dy] = dir;
    for (const s of [-0.2, 0.2]) { ctx.beginPath(); ctx.arc(hx + 0.5 + dx * 0.15 + dy * s, hy + 0.5 + dy * 0.15 + dx * s, 0.1, 0, 7); ctx.fill(); }
  },
});
