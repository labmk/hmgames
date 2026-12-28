/* Pairs: twenty cards, ten animals. The pictures are the device's own emoji. */
import { ARROWS, box, play, taps, word } from '../shell.js';

const W = 4, H = 5, C = 80, ANIMALS = ['🐶', '🐱', '🦊', '🐸', '🐼', '🐵', '🦁', '🐷', '🐙', '🦋'];
let cards, up, tries, back, rest, cursor;

function turn(i) {
  if (up.length === 2) { up = []; back = 0; }   // no need to wait for the two that did not match
  if (cards[i].found || up.includes(i)) return;
  up.push(i);
  if (up.length < 2) return;
  tries++;
  const [a, b] = up.map((j) => cards[j]);
  if (a.kind === b.kind) { a.found = b.found = true; up = []; } else back = 60;
}
play({
  lower: true,
  size: () => ({ w: W * C, h: H * C }),
  start() {
    cards = [...ANIMALS.keys(), ...ANIMALS.keys()].map((kind) => ({ kind, found: false }));
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    up = []; tries = 0; back = 0; rest = 0; cursor = -1;
  },
  score: () => tries,
  result: () => 'won',
  step() {
    if (back && !--back) up = [];
    return cards.every((c) => c.found) && ++rest > 45;
  },
  pointer: taps(C / 3, (x, y) => {
    cursor = -1;
    const a = Math.floor(x / C), b = Math.floor(y / C);
    if (a >= 0 && a < W && b >= 0 && b < H) turn(b * W + a);
  }),
  key(code, repeat) {
    if (ARROWS[code]) {
      if (cursor < 0) { cursor = 0; return true; }
      const [dx, dy] = ARROWS[code], x = (cursor % W) + dx, y = Math.floor(cursor / W) + dy;
      if (x >= 0 && x < W && y >= 0 && y < H) cursor = y * W + x;
    } else if (code === 'Space' || code === 'Enter') { if (!repeat && cursor >= 0) turn(cursor); }
    else return false;
    return true;
  },
  look: () => ({ cards, up }),
  draw(ctx, css) {
    cards.forEach((c, i) => {
      const x = (i % W) * C, y = Math.floor(i / W) * C, face = c.found || up.includes(i);
      ctx.globalAlpha = c.found ? 0.45 : 1;
      ctx.fillStyle = css(face ? '--bg-hover' : '--piece-6');
      box(ctx, x + 4, y + 4, C - 8, C - 8, 10);
      ctx.fillStyle = css(face ? '--text' : '--on-piece');
      if (face) word(ctx, ANIMALS[c.kind], x + C / 2, y + C / 2 + 3, 44);
      else { ctx.beginPath(); ctx.arc(x + C / 2, y + C / 2, 7, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      if (i === cursor) { ctx.strokeStyle = css('--accent'); ctx.lineWidth = 4; ctx.strokeRect(x + 3, y + 3, C - 6, C - 6); }
    });
  },
});
