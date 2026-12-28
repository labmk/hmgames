"""Plays every game in Chromium and WebKit, by keys and by touch: `python3 tests/ui_check.py [screenshot folder] [chromium-phone ...]`.

Without names it runs all six pairs of browser and screen; with names several runs can go side by side.

Not part of CI, which has no browser: docs/development.md says how to run it. A bot jumps over the
cactuses, so it also proves that every stretch of Dino can be survived on a narrow phone."""
import socket
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
import hmc  # noqa: E402

hmc.install_env()
import uvicorn  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

from hmgames.main import create_app  # noqa: E402

with socket.socket() as free:
    free.bind(("127.0.0.1", 0))
    PORT = free.getsockname()[1]
URL = f"http://127.0.0.1:{PORT}"
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
ONLY = set(sys.argv[2:])
VIEWS = {"phone": dict(viewport={"width": 375, "height": 667}, has_touch=True, device_scale_factor=2, color_scheme="light"),
         "side": dict(viewport={"width": 740, "height": 360}, has_touch=True, device_scale_factor=2, color_scheme="dark"),
         "desk": dict(viewport={"width": 1280, "height": 800}, color_scheme="dark")}
# Plays the real step() as fast as it goes: jumps when the next cactus is as near as the speed asks.
BOT = """(goal) => { const g = document.getElementById('stage').game; let best = 0;
  for (let round = 0; round < 5; round++) { g.start(); let dead = false;
    while (!dead && g.score() < goal) { const d = g.next(); if (d !== undefined && d < 28 + g.speed() * 6) g.jump(); dead = g.step(); }
    best = Math.max(best, g.score()); if (!dead) break; }
  return best; }"""


def shot(page, name):
    if SHOTS:
        page.screenshot(path=str(SHOTS / f"{name}.png"))


def state(page):
    return page.evaluate("document.getElementById('stage').dataset.state")


def finger(page, *points, wait=20):
    """One finger over the stage, as the browser would report it."""
    for i, (x, y) in enumerate(points):
        for kind in (["pointerdown"] if i == 0 else ["pointermove"]) + (["pointerup"] if i == len(points) - 1 else []):
            page.evaluate("""([k, x, y]) => document.getElementById('stage').dispatchEvent(new PointerEvent(k,
              {pointerId: 1, isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch'}))""", [kind, x, y])
        page.wait_for_timeout(wait)


def fits(page, name):
    box = page.evaluate("""() => { const c = document.getElementById('canvas').getBoundingClientRect(), d = document.documentElement;
      return [c.left, c.top, innerWidth - c.right, innerHeight - c.bottom, d.scrollWidth <= innerWidth && d.scrollHeight <= innerHeight, c.width] }""")
    assert min(box[:4]) >= 0 and box[4] and box[5] > 80, (name, box)


def dino(page, name, touch):
    page.goto(f"{URL}/play/dino")
    assert state(page) == "ready"
    shot(page, f"{name}-dino-ready")
    page.touchscreen.tap(180, 200) if touch else page.keyboard.press("Space")
    assert state(page) == "running"
    page.wait_for_timeout(500)
    page.touchscreen.tap(180, 200) if touch else page.keyboard.press("Space")
    page.wait_for_timeout(250)
    assert page.evaluate("document.getElementById('canvas').getBoundingClientRect().width") > 300
    page.wait_for_timeout(700)
    shot(page, f"{name}-dino")
    fits(page, name)
    page.keyboard.press("Escape")
    assert state(page) == "paused"
    page.keyboard.press("Space")
    page.wait_for_selector('#stage[data-state="over"]', timeout=30000)
    shot(page, f"{name}-dino-over")
    best = int(page.inner_text("#best"))
    assert best > 5
    reached = page.evaluate(BOT, 1500)
    assert reached >= 1500, (name, "the bot fell at", reached)
    page.click("#choices a")
    page.wait_for_selector(f'[data-best="dino"]:text-is("Best {best}")', timeout=5000)
    return best


def leave(page, name, touch):
    """A game has the whole screen; Pause, Start again and All games are its only controls."""
    press = lambda sel: page.locator(sel).tap() if touch else page.click(sel)  # noqa: E731
    page.goto(URL)
    row = page.evaluate("(() => { const t = [...document.querySelectorAll('.tiles li')].map((e) => Math.round(e.getBoundingClientRect().top)); return t.filter((v) => v === t[0]).length })()")
    assert row == 3 if name.endswith("phone") else row > 3, (name, "tiles in a row", row)
    assert page.locator(".top").count() == 1
    page.goto(f"{URL}/play/dino")
    assert page.locator(".top").count() == 0, (name, "a header over the game")
    press("#veil-action") if touch else page.keyboard.press("Space")
    page.wait_for_timeout(700)
    press("#pause")
    assert state(page) == "paused", (name, state(page))
    shot(page, f"{name}-paused")
    small = page.evaluate("""[...document.querySelectorAll('#pause, #choices a, #choices button')].map((e) => e.getBoundingClientRect())
      .filter((b) => b.width && (b.height < 44 || b.left < 0 || b.right > innerWidth || b.bottom > innerHeight)).length""")
    assert small == 0, (name, "a control is too small or off the screen")
    before = int(page.inner_text("#score"))
    press("#restart")
    assert state(page) == "running" and before > 0 and int(page.inner_text("#score")) < before, (name, before, page.inner_text("#score"))
    page.keyboard.press("Escape")
    press("#choices a")
    page.wait_for_selector(".tiles")


def blocks(page, name, touch):
    look = lambda: page.evaluate("(() => { const l = document.getElementById('stage').game.look(); return {x: l.piece.x, y: l.piece.y, id: l.piece.id, cells: JSON.stringify(l.piece.cells), kind: l.piece.kind} })()")  # noqa: E731
    page.goto(f"{URL}/play/blocks")
    shot(page, f"{name}-blocks-ready")
    page.touchscreen.tap(180, 200) if touch else page.keyboard.press("Space")
    assert state(page) == "running"
    a = look()
    assert a["id"] == 1
    box = page.locator("#canvas").bounding_box()
    cell, cx, cy = box["width"] / 10, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    if touch:
        finger(page, (cx, cy), (cx - cell * 1.2, cy), (cx - cell * 2.2, cy))
        assert look()["x"] == a["x"] - 2
        finger(page, (cx, cy))
        assert a["kind"] == 1 or look()["cells"] != a["cells"]
        finger(page, (cx, cy - 4 * cell), (cx, cy - 2 * cell), (cx, cy), wait=10)
    else:
        page.keyboard.press("ArrowLeft")
        page.keyboard.press("ArrowLeft")
        assert look()["x"] == a["x"] - 2
        page.keyboard.press("ArrowUp")
        assert a["kind"] == 1 or look()["cells"] != a["cells"]
        page.keyboard.press("Space")
    page.wait_for_timeout(120)
    assert look()["id"] == 2, "the shape was not dropped"
    # A full row goes, scores and everything above comes down.
    got = page.evaluate("""() => { const g = document.getElementById('stage').game; g.start(); const b = g.look().board, k = g.look().piece;
      b[19].fill(1); b[18][0] = 5; for (const [x] of k.cells) b[19][x + k.x] = 1;
      b[19][k.x + k.cells[0][0]] = 1; g.key('Space'); const before = g.score(); g.step();
      const l = g.look(); return [before, g.score(), l.lines, l.board[19][0]]; }""")
    assert got[1] == got[0] + 100 and got[2:] == [1, 5], got
    for dx in (-4, 3, 0, -2, 4, 1):
        for _ in range(abs(dx)):
            page.keyboard.press("ArrowLeft" if dx < 0 else "ArrowRight")
        page.keyboard.press("Space")
        page.wait_for_timeout(60)
    shot(page, f"{name}-blocks")
    fits(page, name)
    for _ in range(40):
        page.keyboard.press("Space")
        page.wait_for_timeout(30)
        if state(page) == "over":
            break
    assert state(page) == "over"
    page.keyboard.press("Space")
    assert state(page) == "over", "the last drop dismissed the result"


LOOK = "document.getElementById('stage').game.look()"
# One world position as CSS pixels.
SPOT = """([x, y]) => { const c = document.getElementById('canvas').getBoundingClientRect(), g = document.getElementById('stage').game,
  k = c.width / g.size(c.width, c.height).w; return [c.left + x * k, c.top + y * k] }"""
# Bots on the real step(): each returns what the assertion beside it expects.
BOTS = {
    # eats twenty, then bites the wall
    "snake": ("""(g) => { g.start(); let n = 0;
      while (g.score() < 20 && n++ < 60000) { const { body: [[x, y], ...rest], food: [a, b], dir } = g.look();
        const ok = (d) => { const p = [x + d[0], y + d[1]]; return p.every((v) => v >= 0 && v < 17) && !rest.slice(0, -1).some((q) => q[0] === p[0] && q[1] === p[1]) };
        const all = [['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]]].filter(([, d]) => (d[0] !== -dir[0] || d[1] !== -dir[1]) && ok(d));
        all.sort((p, q) => Math.abs(x + p[1][0] - a) + Math.abs(y + p[1][1] - b) - Math.abs(x + q[1][0] - a) - Math.abs(y + q[1][1] - b));
        if (all.length) g.key(all[0][0]);
        for (let i = 0; i < 10; i++) if (g.step()) { if (g.score() < 5) return 'early'; g.start(); break } else if (g.look().body[0].join() !== [x, y].join()) break }
      const got = g.score(); g.start(); let dead = false; for (let i = 0; i < 400 && !dead; i++) dead = g.step(); return [got, dead] }""", [20, True]),
    "2048": ("""(g) => { g.start(); const z = Array(12).fill(0); g.set([2, 2, 2, 2, ...z]); g.key('ArrowLeft'); const a = g.look().grid.slice(0, 2).join();
      const before = g.score(); g.set([4, 2, 2, 0, ...z]); g.key('ArrowRight'); const b = g.look().grid.slice(2, 4).join();
      g.set([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]); let over = false; for (let i = 0; i < 60; i++) over ||= g.step(); return [a, before, b, over] }""", ["4,4", 8, "4,4", True]),
    # follows the ball to the second wall, then lets three balls go
    "bricks": ("""(g) => { g.start(); let n = 0; while (g.look().level < 2 && n++ < 60000) { const l = g.look(); g.move(l.ball.x + 9 * Math.sin(n / 50)); if (g.step()) return 'lost' }
      const level = g.look().level; g.start(); let over = false; n = 0; while (!over && n++ < 20000) { const l = g.look(); g.move(l.ball.x < 60 ? 110 : 10); over = g.step() } return [level, over, g.look().lives] }""", [2, True, 0]),
    # opens every free cell, then a mine
    "mines": ("""(g) => { const at = (i) => [(i % 9 + .5) * 40, (Math.floor(i / 9) + 1.5) * 40], tap = (i) => { g.pointer('down', ...at(i)); g.pointer('up', ...at(i)) };
      const wait = () => { let over = false; for (let i = 0; i < 80; i++) over ||= g.step(); return over };
      g.start(); tap(40); const first = g.look().mine.filter(Boolean).length; g.pointer('down', ...at(g.look().mine.indexOf(true))); for (let i = 0; i < 30; i++) g.step(); g.pointer('up', ...at(g.look().mine.indexOf(true)));
      const flags = g.look().flag.filter(Boolean).length; for (let i = 0; i < 108; i++) if (!g.look().mine[i]) tap(i); const won = [wait(), g.result(), g.counts()];
      g.start(); tap(0); tap(g.look().mine.indexOf(true)); return [first, flags, ...won, wait(), g.result(), g.counts()] }""", [16, 1, True, "won", True, True, "over", False]),
    "bird": ("""(g) => { let best = 0; for (let r = 0; r < 5 && best < 60; r++) { g.start(); let dead = false; while (!dead && g.score() < 60) { const l = g.look(); if (l.y > (l.gap ?? 150) + 16 && l.vy > 0) g.flap(); dead = g.step() } best = Math.max(best, g.score()) }
      g.start(); let n = 0; while (!g.step() && n < 1000) n++; return [best, n < 1000] }""", [60, True]),
    "pairs": ("""(g) => { g.start(); const tap = (i) => { const p = [(i % 4 + .5) * 80, (Math.floor(i / 4) + .5) * 80]; g.pointer('down', ...p); g.pointer('up', ...p) };
      const k = g.look().cards.map((c) => c.kind); tap(0); tap(k.findIndex((v) => v !== k[0])); const open = g.look().up.length; for (let i = 0; i < 61; i++) g.step(); const shut = g.look().up.length;
      for (let v = 0; v < 10; v++) k.forEach((q, i) => q === v && tap(i)); let over = false; for (let i = 0; i < 50; i++) over ||= g.step(); return [open, shut, over, g.score()] }""", [2, 0, True, 11]),
    # moves under the lowest alien and away from bombs until the third wave; standing still loses
    "aliens": ("""(g) => { let wave = 0; for (let r = 0; r < 5 && wave < 3; r++) { g.start(); let dead = false, n = 0; while (!dead && g.look().wave < 3 && n++ < 60000) { const l = g.look(), near = l.bombs.find((b) => b.y > 150 && Math.abs(b.x - l.x) < 12);
        const t = l.foes.reduce((a, b) => (b[1] > a[1] ? b : a))[0] + 5; g.move(near ? l.x + (l.x > near.x === l.x < 150 ? 2 : l.x < 10 ? 2 : -2) : l.x + Math.max(-2, Math.min(2, t - l.x))); dead = g.step() } wave = g.look().wave }
      g.start(); let n = 0; while (!g.step() && n < 60000) n++; return [wave, n < 60000] }""", [3, True]),
    # the computer takes a win, stops one, and two people get their turns
    "four": ("""(g) => { const B = () => Array(42).fill(0), run = () => { let over = false; for (let i = 0; i < 400 && !over; i++) over = g.step(); return over }, settle = () => { for (let i = 0; i < 400 && (i < 3 || g.look().busy); i++) g.step() };
      const put = (c) => { g.pointer('down', c * 40 + 20, 100); g.pointer('up', c * 40 + 20, 100) };
      g.start(); let b = B(); b[35] = b[36] = 1; g.set(b); put(2); settle(); const stopped = g.look().board[38] === 2;
      g.start(); b = B(); b[35] = b[36] = b[37] = 2; g.set(b); put(6); run(); const lost = g.result();
      g.start(); b = B(); b[35] = b[36] = b[37] = 1; g.set(b); put(3); run(); const won = [g.result(), g.score()];
      g.start(); g.key('Digit2'); put(0); settle(); put(1); settle(); const l = g.look(); const two = [l.board[35], l.board[36], l.turn, l.players]; g.start(); g.key('Digit1'); return [stopped, lost, ...won, ...two] }""",
             [True, "over", "won", 1, 1, 2, 1, 2]),
}


def moves(page, game, touch):
    """The first thing a person does in each game, through the browser's own events."""
    look = lambda: page.evaluate(LOOK)  # noqa: E731
    go = lambda *pts, **k: finger(page, *[page.evaluate(SPOT, list(p)) for p in pts], **k)  # noqa: E731
    if game == "snake":
        go((8, 8), (8, 5)) if touch else page.keyboard.press("ArrowUp")
        page.wait_for_timeout(300)
        assert look()["dir"] == [0, -1]
    elif game == "2048":
        before = look()["grid"]
        for _ in range(2):   # one of two directions always moves something
            go((160, 160), (60, 160)) if touch else page.keyboard.press("ArrowLeft")
            go((160, 160), (160, 260)) if touch else page.keyboard.press("ArrowDown")
        assert look()["grid"] != before
    elif game in ("bricks", "aliens"):
        x = look()["x"]
        if touch:
            go((40, 100), (60, 100), (70, 100))
        else:
            page.keyboard.down("ArrowRight")
            page.wait_for_timeout(200)
            page.keyboard.up("ArrowRight")
        page.wait_for_timeout(50)
        assert look()["x"] > x + 8
        x = look()["x"]
        page.wait_for_timeout(100)
        assert look()["x"] == x, "it keeps moving"
    elif game == "mines":
        if touch:
            go((180, 260))
        else:
            page.keyboard.press("ArrowUp")
            page.keyboard.press("Space")
        assert sum(look()["open"]) >= 4
    elif game == "bird":
        for _ in range(3):
            go((100, 100)) if touch else page.keyboard.press("Space")
            assert look()["vy"] < 0
            page.wait_for_timeout(250)
    elif game == "pairs":
        go((40, 40)) if touch else (page.keyboard.press("ArrowDown"), page.keyboard.press("Space"))
        assert look()["up"] == [0]
    elif game == "four":
        go((140, 100)) if touch else (page.keyboard.press("ArrowLeft"), page.keyboard.press("Space"))
        page.wait_for_timeout(2500)
        assert sum(1 for v in look()["board"] if v) == 2, "the computer did not answer"


def rest(page, name, touch):
    for game, (bot, expected) in BOTS.items():
        page.goto(f"{URL}/play/{game}")
        page.touchscreen.tap(180, 200) if touch else page.keyboard.press("Space")
        assert state(page) == "running", game
        moves(page, game, touch)
        fits(page, f"{name}-{game}")
        shot(page, f"{name}-{game}")
        page.keyboard.press("Escape")
        assert state(page) == "paused", game
        got = page.evaluate(f"({bot})(document.getElementById('stage').game)")
        assert got == expected, (name, game, got)


RETRO = "document.getElementById('stage').retro"
PICTURE = "(() => { const c = document.getElementById('canvas'); return c.toDataURL() })()"


def many(page):
    return page.evaluate("""() => { const c = document.getElementById('canvas');
      const d = new Uint32Array(c.getContext('2d').getImageData(0, 0, 160, 144).data.buffer); return new Set(d).size }""")


def ahead(page, seconds):
    """The real emulator, as fast as it goes."""
    page.evaluate(f"(n) => {{ for (let i = 0; i < n * 60; i++) {RETRO}.run(1 / 60); {RETRO}.paint(); }}", seconds)


def thumb(page, key, kind, finger=1, dx=0, dy=0):
    page.evaluate("""([key, kind, id, dx, dy]) => { const el = document.querySelector(`#pad [data-key="${key}"]`), b = el.getBoundingClientRect();
      const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
      (document.elementFromPoint(x, y)).dispatchEvent(new PointerEvent(kind, {pointerId: id, isPrimary: id === 1, bubbles: true,
        cancelable: true, clientX: x, clientY: y, pointerType: 'touch'})) }""", [key, kind, finger, dx, dy])


def begin(page, touch):
    page.locator("#veil").tap() if touch else page.keyboard.press("Space")
    page.wait_for_selector('#stage[data-state="running"]', timeout=15000)


def retro(page, name, touch):
    down = lambda: sorted(page.evaluate(f"{RETRO}.down()"))  # noqa: E731
    for game in ("libbet", "tobu"):
        page.goto(f"{URL}/play/{game}")
        shot(page, f"{name}-{game}-ready")
        begin(page, touch)
        ahead(page, 8)
        assert many(page) > 1, (name, game, "a blank screen")
        title = page.evaluate(PICTURE)
        if touch:
            for key in ("up", "down", "left", "right", "A", "B", "start", "select"):
                thumb(page, key, "pointerdown")
                assert down() == [key], (name, game, key, down())
                thumb(page, key, "pointerup")
            thumb(page, "left", "pointerdown", 1)
            thumb(page, "A", "pointerdown", 2)
            assert down() == ["A", "left"], (name, down())
            thumb(page, "up", "pointermove", 1, dx=-45)
            assert down() == ["A", "left", "up"], (name, down())
            thumb(page, "left", "pointerup", 1)
            thumb(page, "A", "pointerup", 2)
            assert down() == []
            box = page.evaluate("""() => [...document.querySelectorAll('#pad [data-key], #canvas')].map((e) => e.getBoundingClientRect())
              .every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && b.width >= 44 && b.height >= 44)""")
            assert box, (name, "the pad does not fit")
        for _ in range(3):
            thumb(page, "start", "pointerdown") if touch else page.keyboard.down("Enter")
            ahead(page, 0.2)
            thumb(page, "start", "pointerup") if touch else page.keyboard.up("Enter")
            ahead(page, 3)
        assert page.evaluate(PICTURE) != title, (name, game, "Start did nothing")
        shot(page, f"{name}-{game}")
        page.keyboard.press("Escape")
        assert state(page) == "paused"
        still = page.evaluate(PICTURE)
        page.wait_for_timeout(200)
        assert page.evaluate(PICTURE) == still
    # The shelf: a file that is no game, then one that is; it is still there after a reload, with its save.
    page.goto(f"{URL}/play/cartridge")
    page.set_input_files("#shelf-file", {"name": "photo.gb", "mimeType": "", "buffer": b"x" * 40000})
    page.wait_for_selector("#shelf-note:has-text('not a Game Boy game')")
    file = ROOT / "hmgames" / "static" / "retro" / "tobu.gb"
    page.set_input_files("#shelf-file", {"name": "Mine.gb", "mimeType": "", "buffer": file.read_bytes()})
    page.wait_for_selector("#shelf-list .start")
    page.reload()
    page.wait_for_selector("#shelf-list .start:text-is('Mine')")
    shot(page, f"{name}-shelf")
    page.click("#shelf-list .start")
    page.wait_for_selector('#stage[data-state="running"]', timeout=15000)
    ahead(page, 5)
    ram = page.evaluate(f"(() => {{ const r = {RETRO}; r.touch(); r.keep(); return [...r.ram()].join() }})()")
    assert len(set(ram.split(","))) > 1, "the game saved nothing"
    page.wait_for_timeout(300)
    page.keyboard.press("Escape")
    kept = page.evaluate("""() => new Promise((ok) => { indexedDB.open(document.body.dataset.app + ':retro').onsuccess = (e) => {
      e.target.result.transaction('saves').objectStore('saves').getAll().onsuccess = (r) => ok(r.target.result.map((s) => [...s].join())) } })""")
    assert ram in kept, (name, "the save was not kept")
    page.reload()
    page.click("#shelf-list .start")
    page.wait_for_selector('#stage[data-state="running"]', timeout=15000)
    assert page.evaluate(f"[...{RETRO}.ram()].join()") == ram, (name, "the save did not come back")
    page.reload()
    page.click("#shelf-list li button:nth-child(2)")
    page.click("#shelf-list li button:nth-child(2)")
    page.wait_for_selector("#shelf-list li", state="detached")
    page.goto(f"{URL}/play/tobu")   # over the shelf there is nothing to hear
    page.click("#sound")
    page.reload()
    assert page.get_attribute("#sound", "aria-pressed") == "false"


def start(p, engine):
    """Playwright's own browser, or the Chrome that is installed where its Chromium is not."""
    if engine == "chromium" and not Path(p.chromium.executable_path).exists():
        return p.chromium.launch(channel="chrome")
    return getattr(p, engine).launch()


def main():
    server = uvicorn.Server(uvicorn.Config(create_app(base_path=""), host="127.0.0.1", port=PORT, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.05)
    with sync_playwright() as p:
        for engine in ("chromium", "webkit"):
            if ONLY and not any(o.startswith(engine) for o in ONLY):
                continue
            browser = start(p, engine)
            for view, how in VIEWS.items():
                if ONLY and f"{engine}-{view}" not in ONLY:
                    continue
                ctx = browser.new_context(locale="en-GB", **how)
                ctx.add_cookies([{"name": "hm_access", "value": hmc.token("anna", "user"), "url": URL}])
                page, name, errors = ctx.new_page(), f"{engine}-{view}", []
                # A navigation that overtakes the kit's page transition cancels it; the page itself is fine.
                page.on("pageerror", lambda e: errors.append(str(e)) if "Transition was" not in str(e) else None)
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "/_hmc/" not in str(m.location) else None)
                best = dino(page, name, "has_touch" in how)
                shot(page, f"{name}-home")
                leave(page, name, "has_touch" in how)
                blocks(page, name, "has_touch" in how)
                rest(page, name, "has_touch" in how)
                retro(page, name, "has_touch" in how)
                if SHOTS:   # WebKit's screenshot injects a style, which the CSP refuses
                    errors = [e for e in errors if "Refused to apply a stylesheet" not in e]
                assert not errors, (name, errors)
                print("ok", name, "dino", best)
                ctx.close()
            browser.close()
    server.should_exit = True


main()
