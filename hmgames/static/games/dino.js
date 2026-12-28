/* Dino: run, and jump over the cactuses. One control. The world is as wide as the screen allows. */
import { play, sprite } from '../shell.js';

const HEIGHT = 240, GROUND = 200, X = 28, PIXEL = 2;
const GRAVITY = 0.6, JUMP = -10.5;
const AIR = Math.ceil((2 * -JUMP) / GRAVITY);   // ticks from the ground to the ground

const BODY = [
  '...........########.',
  '..........##.#######',
  '..........##########',
  '..........##########',
  '..........#####.....',
  '..........########..',
  '#........#####......',
  '#.......######......',
  '##....##########....',
  '###..#########.#....',
  '##############......',
  '##############......',
  '.############.......',
  '..##########........',
  '...########.........',
  '....######..........',
];
const LEGS = {
  stand: ['....##.##...........', '....#...#...........', '....##..##..........'],
  left: ['....##.###..........', '....#...............', '....##..............'],
  right: ['....###.##..........', '........#...........', '........##..........'],
};
const CACTI = [
  ['..##..', '..##..', '#.##..', '#.##.#', '#.##.#', '####.#', '..####', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  ['...###...', '...###...', '...###...', '##.###...', '##.###.##', '##.###.##', '##.###.##', '##.###.##', '######.##', '.########',
    '...#####.', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...'],
];
const SHAPES = [[0], [0], [1], [0, 0], [1, 0], [0, 0, 0]];   // what may stand together

let width = 600, y, vy, ticks, speed, scroll, cacti, gap, wanted;

const tall = (kind) => CACTI[kind].length * PIXEL;
const wide = (kind) => CACTI[kind][0].length * PIXEL;

function grow() {
  const shape = SHAPES[Math.floor(Math.random() * (ticks < 600 ? 3 : SHAPES.length))];   // singles for ten seconds
  let x = width + 10;
  for (const kind of shape) {
    cacti.push({ kind, x });
    x += wide(kind) + 1;
  }
  gap = x - width + speed * (AIR + 18 + Math.random() * 55);   // always room to land and jump again
}

const game = {
  size(w, h) {
    width = Math.max(320, Math.min(760, h < HEIGHT ? (HEIGHT * w) / h : w));   // a phone on its side fills its width
    return { w: width, h: HEIGHT };
  },
  start() { y = 0; vy = 0; ticks = 0; speed = 4.5; scroll = 0; cacti = []; gap = 200; wanted = 0; },
  score: () => Math.floor(ticks / 6),
  step() {
    ticks++;
    // Faster with time, but a narrow screen shows a cactus later, so its limit is lower.
    speed = Math.min(4.5 + ticks / 900, 11, width / 48);
    scroll += speed;
    if (wanted) {
      wanted--;
      if (y === 0) { vy = JUMP; wanted = 0; }
    }
    if (vy || y) {
      y += vy;
      vy += GRAVITY;
      if (y >= 0) { y = 0; vy = 0; }
    }
    for (const c of cacti) c.x -= speed;
    if (cacti.length && cacti[0].x < -40) cacti.shift();
    if ((gap -= speed) <= 0) grow();
    // The dino's box is its body without snout and tail: a near miss is a miss.
    return cacti.some((c) => c.x + 2 < X + 28 && c.x + wide(c.kind) - 2 > X + 8 && y > 4 - tall(c.kind));
  },
  jump() { wanted = 8; },   // pressed just before landing still counts
  key(code, repeat) {
    if (code !== 'Space' && code !== 'ArrowUp') return code === 'ArrowDown';
    if (!repeat) this.jump();
    return true;
  },
  pointer(kind) { if (kind === 'down') this.jump(); },
  next: () => cacti.find((c) => c.x + wide(c.kind) > X + 8)?.x - X,
  speed: () => speed,
  draw(ctx, css) {
    ctx.fillStyle = css('--border-strong');
    ctx.fillRect(0, GROUND, width, 2);
    for (let i = 0; i < 14; i++) {   // pebbles, so standing cactuses read as running
      const span = width + 60, x = (((i * 97.3 - scroll) % span) + span) % span - 30;
      ctx.fillRect(x, GROUND + 8 + ((i * 7) % 18), 4 + (i % 3) * 4, 2);
    }
    ctx.fillStyle = css('--success');
    for (const c of cacti) sprite(ctx, CACTI[c.kind], c.x, GROUND + 2 - tall(c.kind), PIXEL);
    ctx.fillStyle = css('--text');
    const legs = y < 0 || !ticks ? 'stand' : Math.floor(ticks / 6) % 2 ? 'left' : 'right';
    sprite(ctx, [...BODY, ...LEGS[legs]], X, GROUND + 2 + y - (BODY.length + 3) * PIXEL, PIXEL);
  },
};
play(game);
