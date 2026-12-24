import { SHAPES, CORAL, pick, rng } from "./pieces";
import { store } from "./store";
import { sfx, unlockAudio, isMuted, setMuted } from "./sound";

const N = 10;
type Mode = "classic" | "daily";
type TrayPiece = { shape: number; color: number; used: boolean };
type Fish = { x: number; y: number; vx: number; vy: number; size: number; hue: number; turtle: boolean; phase: number; free: boolean };
type Pop = { x: number; y: number; text: string; t: number; color: string };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $("cv") as HTMLCanvasElement;
const g = cv.getContext("2d")!;

// ---------- Game state ----------
let board: number[] = new Array(N * N).fill(-1); // -1 empty, else colour index
let tray: TrayPiece[] = [];
let rand = Math.random;
let mode: Mode = "classic";
let score = 0, lines = 0, fishFreed = 0, turtles = 0, combo = 0, bestCombo = 0;
let state: "menu" | "play" | "paused" | "over" = "menu";
let fish: Fish[] = []; // swim in the background once freed
let pops: Pop[] = [];
let flashes: { cells: number[]; t: number }[] = [];
let shake = 0;

const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const bestKey = () => (mode === "daily" ? `daily:${todayKey()}` : "best");

function newTray() {
  tray = [0, 1, 2].map(() => ({ shape: pick(rand), color: Math.floor(rand() * CORAL.length), used: false }));
}

function fits(shape: number, r: number, c: number) {
  for (const [dy, dx] of SHAPES[shape].cells) {
    const y = r + dy, x = c + dx;
    if (y < 0 || x < 0 || y >= N || x >= N || board[y * N + x] >= 0) return false;
  }
  return true;
}
function fitsAnywhere(shape: number) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(shape, r, c)) return true;
  return false;
}

function start(m: Mode) {
  mode = m;
  rand = m === "daily" ? rng(Number(todayKey().replace(/-/g, ""))) : Math.random;
  board.fill(-1);
  score = 0; lines = 0; fishFreed = 0; turtles = 0; combo = 0; bestCombo = 0;
  fish = []; pops = []; flashes = [];
  newTray();
  state = "play";
  $("start").hidden = true; $("over").hidden = true; $("pause").hidden = true; $("hud").hidden = false;
  $("mode").textContent = m === "daily" ? `Daily Reef · ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "";
  paintHud();
}

function paintHud() {
  $("score").textContent = score.toLocaleString("en-GB");
  $("best").textContent = `Best ${Math.max(score, store.get<number>(bestKey(), 0)).toLocaleString("en-GB")}`;
}

function place(i: number, r: number, c: number) {
  const p = tray[i];
  const sh = SHAPES[p.shape];
  for (const [dy, dx] of sh.cells) board[(r + dy) * N + c + dx] = p.color;
  p.used = true;
  score += sh.cells.length;
  sfx.place();

  // Which rows and columns are full?
  const rows: number[] = [], cols: number[] = [];
  for (let k = 0; k < N; k++) {
    let rf = true, cf = true;
    for (let j = 0; j < N; j++) { if (board[k * N + j] < 0) rf = false; if (board[j * N + k] < 0) cf = false; }
    if (rf) rows.push(k);
    if (cf) cols.push(k);
  }
  const n = rows.length + cols.length;
  if (n > 0) {
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    const cleared = new Set<number>();
    for (const r0 of rows) for (let j = 0; j < N; j++) cleared.add(r0 * N + j);
    for (const c0 of cols) for (let j = 0; j < N; j++) cleared.add(j * N + c0);
    const cells = [...cleared];
    const gained = Math.round(cells.length * 2 * n * (1 + (combo - 1) * 0.5));
    score += gained;
    lines += n;
    const L = layoutNow();
    const cx = (c + sh.w / 2) * L.cell + L.bx, cy = (r + sh.h / 2) * L.cell + L.by;
    pops.push({ x: cx, y: cy, text: `+${gained}`, t: 0, color: "#fff" });
    if (combo > 1) pops.push({ x: cx, y: cy + 26 * (L.cell / 34), text: `Combo ×${combo}`, t: -0.1, color: "#ffc857" });
    // Release fish from the cleared cells
    for (let k = 0; k < cells.length; k += 3) {
      const idx = cells[k];
      spawnFish(L.bx + (idx % N + 0.5) * L.cell, L.by + (Math.floor(idx / N) + 0.5) * L.cell, false);
      fishFreed++;
    }
    if (rows.length && cols.length) {
      turtles++;
      score += 50;
      spawnFish(cx, cy, true);
      pops.push({ x: cx, y: cy - 30 * (L.cell / 34), text: "Turtle! +50", t: -0.2, color: "#5ce1c6" });
      sfx.turtle();
    } else sfx.clear(n);
    flashes.push({ cells, t: 0 });
    for (const idx of cells) board[idx] = -1;
    shake = Math.min(10, 3 + n * 2);
  } else combo = 0;

  if (tray.every((t) => t.used)) newTray();
  paintHud();
  if (!tray.some((t) => !t.used && fitsAnywhere(t.shape))) setTimeout(gameOver, 700);
}

function spawnFish(x: number, y: number, turtle: boolean) {
  const a = Math.random() * Math.PI * 2;
  fish.push({ x, y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 80 - 40, size: turtle ? 18 : 6 + Math.random() * 5, hue: Math.floor(Math.random() * CORAL.length), turtle, phase: Math.random() * 6, free: true });
  if (fish.length > 70) fish.splice(fish.findIndex((f) => !f.turtle), 1);
}

function gameOver() {
  if (state !== "play") return;
  state = "over";
  sfx.over();
  const prev = store.get<number>(bestKey(), 0);
  const isBest = score > prev;
  if (isBest) store.set(bestKey(), score);
  $("o-kicker").textContent = mode === "daily" ? "Daily Reef finished" : "No more room";
  $("o-score").textContent = score.toLocaleString("en-GB");
  $("o-best").textContent = isBest ? (prev ? `New best! Your old best was ${prev.toLocaleString("en-GB")}.` : "Your first score. Now beat it!") : `Best: ${prev.toLocaleString("en-GB")}`;
  $("o-lines").textContent = String(lines);
  $("o-fish").textContent = String(fishFreed);
  $("o-turtles").textContent = String(turtles);
  $("o-combo").textContent = combo > 0 || bestCombo > 0 ? `×${bestCombo}` : "0";
  drawTank();
  $("over").hidden = false;
  $("hud").hidden = true;
}

// ---------- Layout ----------
type Layout = { W: number; H: number; cell: number; bx: number; by: number; tray: { x: number; y: number; w: number; h: number }[]; trayCell: number };
let dpr = 1;
function layoutNow(): Layout {
  const W = cv.width / dpr, H = cv.height / dpr;
  const landscape = W > H * 1.15;
  const top = 58;
  if (landscape) {
    const size = Math.min(H - top - 12, (W - 24) * 0.62);
    const cell = Math.floor(size / N);
    const bx = Math.round(Math.max(12, (W - cell * N - Math.min(W * 0.32, cell * 5.4)) / 2 - 6)), by = Math.round(top + (H - top - cell * N) / 2 - 4);
    const tx = bx + cell * N + 16, tw = Math.max(80, W - tx - 12), th = (cell * N) / 3;
    const tray = [0, 1, 2].map((k) => ({ x: tx, y: by + k * th, w: tw, h: th }));
    return { W, H, cell, bx, by, tray, trayCell: Math.min(cell * 0.6, (th - 12) / 5, (tw - 12) / 5) };
  }
  const trayH = Math.min(170, H * 0.22);
  const size = Math.min(W - 20, H - top - trayH - 20);
  const cell = Math.floor(size / N);
  const bx = Math.round((W - cell * N) / 2), by = Math.round(top + Math.max(0, (H - top - trayH - cell * N) / 2 - 6));
  const ty = by + cell * N + 12, tw = (W - 20) / 3;
  const tray = [0, 1, 2].map((k) => ({ x: 10 + k * tw, y: ty, w: tw, h: Math.min(trayH, H - ty - 8) }));
  return { W, H, cell, bx, by, tray, trayCell: Math.min(cell * 0.7, (tw - 14) / 5, (trayH - 14) / 5) };
}
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr);
  cv.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();

// ---------- Input ----------
let drag: { i: number; x: number; y: number; lift: number } | null = null;
function ghostAt(L: Layout) {
  if (!drag) return null;
  const sh = SHAPES[tray[drag.i].shape];
  const px = drag.x - (sh.w * L.cell) / 2, py = drag.y - drag.lift - (sh.h * L.cell) / 2;
  const c = Math.round((px - L.bx) / L.cell), r = Math.round((py - L.by) / L.cell);
  return { r, c, ok: fits(tray[drag.i].shape, r, c), px, py };
}
cv.addEventListener("pointerdown", (e) => {
  if (state !== "play") return;
  unlockAudio();
  const L = layoutNow();
  L.tray.forEach((t, i) => {
    if (!tray[i].used && e.clientX >= t.x && e.clientX <= t.x + t.w && e.clientY >= t.y && e.clientY <= t.y + t.h) {
      const touch = e.pointerType === "touch";
      drag = { i, x: e.clientX, y: e.clientY, lift: touch ? L.cell * 2.2 : L.cell * 0.6 };
      cv.setPointerCapture(e.pointerId);
      sfx.pick();
    }
  });
});
cv.addEventListener("pointermove", (e) => { if (drag) { drag.x = e.clientX; drag.y = e.clientY; } });
const drop = () => {
  if (!drag) return;
  const L = layoutNow();
  const gh = ghostAt(L);
  const i = drag.i;
  drag = null;
  if (gh && gh.ok && state === "play") place(i, gh.r, gh.c);
  else if (gh && gh.r > -3 && gh.r < N + 1 && gh.c > -3 && gh.c < N + 1) sfx.bad();
};
cv.addEventListener("pointerup", drop);
cv.addEventListener("pointercancel", () => { drag = null; });

// ---------- Drawing ----------
function cellBlock(x: number, y: number, s: number, color: string, alpha = 1) {
  g.globalAlpha = alpha;
  const r = s * 0.22;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x + 1.5, y + 1.5, s - 3, s - 3, r);
  g.fill();
  // glassy highlight
  g.fillStyle = "rgba(255,255,255,0.28)";
  g.beginPath();
  g.roundRect(x + s * 0.18, y + s * 0.14, s * 0.64, s * 0.2, s * 0.1);
  g.fill();
  g.fillStyle = "rgba(0,0,0,0.14)";
  g.beginPath();
  g.roundRect(x + 1.5, y + s * 0.72, s - 3, s * 0.26, [0, 0, r, r]);
  g.fill();
  g.globalAlpha = 1;
}

function drawFish(f: Fish, t: number, ctx = g) {
  const dir = Math.sign(f.vx) || 1;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(dir, 1);
  if (f.turtle) {
    ctx.fillStyle = "#3fbf8f";
    const flap = Math.sin(t * 6 + f.phase) * 0.4;
    for (const [fx, fy, ang] of [[6, -9, -0.6 + flap], [6, 9, 0.6 - flap], [-8, -7, -2.4 - flap], [-8, 7, 2.4 + flap]] as const) {
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(4, 0, 6, 2.6, 0, 0, 6.28); ctx.fill(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(14, 0, 4.5, 0, 6.28); ctx.fill();
    ctx.fillStyle = "#8a6a3a"; ctx.beginPath(); ctx.ellipse(0, 0, 12, 9.5, 0, 0, 6.28); ctx.fill();
    ctx.strokeStyle = "#c99b5a"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 0, 6, 5, 0, 0, 6.28); ctx.stroke();
  } else {
    const s = f.size;
    const wag = Math.sin(t * 10 + f.phase) * s * 0.35;
    ctx.fillStyle = CORAL[f.hue];
    ctx.beginPath(); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(-s * 1.5, -s * 0.6 + wag); ctx.lineTo(-s * 1.5, s * 0.6 + wag); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.62, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = "#06343f"; ctx.beginPath(); ctx.arc(s * 0.5, -s * 0.12, s * 0.14, 0, 6.28); ctx.fill();
  }
  ctx.restore();
}

let bubbles = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, s: 10 + Math.random() * 25 }));

function background(L: Layout, t: number, dt: number) {
  const grd = g.createLinearGradient(0, 0, 0, L.H);
  grd.addColorStop(0, "#0e7182"); grd.addColorStop(0.55, "#07404c"); grd.addColorStop(1, "#042a33");
  g.fillStyle = grd; g.fillRect(0, 0, L.W, L.H);
  // light rays
  g.save(); g.globalCompositeOperation = "lighter";
  for (let k = 0; k < 4; k++) {
    const x = ((k * 0.29 + Math.sin(t * 0.15 + k) * 0.04) % 1) * L.W;
    const rg = g.createLinearGradient(0, 0, 0, L.H * 0.8);
    rg.addColorStop(0, "rgba(180,255,240,0.09)"); rg.addColorStop(1, "rgba(180,255,240,0)");
    g.fillStyle = rg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 70, 0); g.lineTo(x + 170, L.H * 0.8); g.lineTo(x + 40, L.H * 0.8); g.closePath(); g.fill();
  }
  g.restore();
  // bubbles
  g.strokeStyle = "rgba(230,255,251,0.35)"; g.lineWidth = 1;
  for (const b of bubbles) {
    b.y -= (b.s * dt) / L.H;
    if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
    g.beginPath(); g.arc(b.x * L.W + Math.sin(t + b.s) * 6, b.y * L.H, b.r, 0, 6.28); g.stroke();
  }
  // sand and weed
  g.fillStyle = "#c9b27a"; g.globalAlpha = 0.18;
  g.beginPath(); g.moveTo(0, L.H); for (let x = 0; x <= L.W; x += 30) g.lineTo(x, L.H - 14 - Math.sin(x * 0.03) * 6); g.lineTo(L.W, L.H); g.fill();
  g.globalAlpha = 1;
}

function step(dt: number, L: Layout) {
  for (const f of fish) {
    // wander, staying on screen
    f.vx += (Math.random() - 0.5) * 40 * dt;
    f.vy += (Math.random() - 0.5) * 30 * dt;
    const sp = Math.hypot(f.vx, f.vy), want = f.turtle ? 30 : 45;
    f.vx += ((f.vx / (sp || 1)) * want - f.vx) * dt;
    f.vy += ((f.vy / (sp || 1)) * want * 0.4 - f.vy) * dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < 10) f.vx = Math.abs(f.vx); if (f.x > L.W - 10) f.vx = -Math.abs(f.vx);
    if (f.y < 60) f.vy = Math.abs(f.vy); if (f.y > L.H - 20) f.vy = -Math.abs(f.vy);
  }
  for (const p of pops) p.t += dt;
  pops = pops.filter((p) => p.t < 1.2);
  for (const fl of flashes) fl.t += dt;
  flashes = flashes.filter((f) => f.t < 0.45);
  shake = Math.max(0, shake - dt * 30);
}

function draw(t: number, dt: number) {
  const L = layoutNow();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  background(L, t, dt);
  if (state !== "paused") step(dt, L);
  for (const f of fish) drawFish(f, t);

  const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
  g.save(); g.translate(sx, sy);
  // board glass
  const { bx, by, cell } = L;
  g.fillStyle = "rgba(2,30,38,0.55)";
  g.beginPath(); g.roundRect(bx - 8, by - 8, cell * N + 16, cell * N + 16, 18); g.fill();
  g.strokeStyle = "rgba(170,255,240,0.25)"; g.lineWidth = 1.5; g.stroke();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const v = board[r * N + c];
    if (v < 0) {
      g.fillStyle = (r + c) % 2 ? "rgba(170,255,240,0.05)" : "rgba(170,255,240,0.08)";
      g.beginPath(); g.roundRect(bx + c * cell + 2, by + r * cell + 2, cell - 4, cell - 4, cell * 0.2); g.fill();
    } else cellBlock(bx + c * cell, by + r * cell, cell, CORAL[v]);
  }
  // ghost and line preview
  const gh = ghostAt(L);
  if (drag && gh && gh.ok) {
    const sh = SHAPES[tray[drag.i].shape];
    const tmp = board.slice();
    for (const [dy, dx] of sh.cells) tmp[(gh.r + dy) * N + gh.c + dx] = 99;
    for (let k = 0; k < N; k++) {
      let rf = true, cf = true;
      for (let j = 0; j < N; j++) { if (tmp[k * N + j] < 0) rf = false; if (tmp[j * N + k] < 0) cf = false; }
      g.fillStyle = "rgba(255,200,87,0.18)";
      if (rf) g.fillRect(bx, by + k * cell, cell * N, cell);
      if (cf) g.fillRect(bx + k * cell, by, cell, cell * N);
    }
    for (const [dy, dx] of sh.cells) cellBlock(bx + (gh.c + dx) * cell, by + (gh.r + dy) * cell, cell, CORAL[tray[drag.i].color], 0.38);
  }
  for (const fl of flashes) {
    g.fillStyle = `rgba(255,255,255,${0.7 * (1 - fl.t / 0.45)})`;
    for (const idx of fl.cells) { g.beginPath(); g.roundRect(bx + (idx % N) * cell + 2, by + Math.floor(idx / N) * cell + 2, cell - 4, cell - 4, cell * 0.2); g.fill(); }
  }
  g.restore();

  // tray
  L.tray.forEach((slot, i) => {
    const p = tray[i];
    if (!p || p.used || (drag && drag.i === i)) return;
    const sh = SHAPES[p.shape];
    const s = L.trayCell;
    const ox = slot.x + (slot.w - sh.w * s) / 2, oy = slot.y + (slot.h - sh.h * s) / 2;
    const canFit = state !== "play" || fitsAnywhere(p.shape);
    for (const [dy, dx] of sh.cells) cellBlock(ox + dx * s, oy + dy * s, s, CORAL[p.color], canFit ? 1 : 0.3);
  });
  // dragged piece
  if (drag && gh) {
    const p = tray[drag.i];
    for (const [dy, dx] of SHAPES[p.shape].cells) cellBlock(gh.px + dx * cell, gh.py + dy * cell, cell, CORAL[p.color], 0.95);
  }
  // pop-ups
  for (const p of pops) {
    if (p.t < 0) continue;
    const a = 1 - p.t / 1.2;
    g.globalAlpha = Math.max(0, a);
    g.font = `900 ${Math.round(Math.max(16, cell * 0.7))}px "Trebuchet MS", system-ui, sans-serif`;
    g.textAlign = "center";
    g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = "rgba(4,42,51,0.8)";
    g.strokeText(p.text, p.x, p.y - p.t * 40);
    g.fillStyle = p.color; g.fillText(p.text, p.x, p.y - p.t * 40);
    g.globalAlpha = 1;
  }
}

function drawTank() {
  const tc = $("tank") as HTMLCanvasElement;
  const c = tc.getContext("2d")!;
  const grd = c.createLinearGradient(0, 0, 0, 220);
  grd.addColorStop(0, "#0e7182"); grd.addColorStop(1, "#063c47");
  c.fillStyle = grd; c.fillRect(0, 0, 600, 220);
  c.fillStyle = "#c9b27a"; c.globalAlpha = 0.5;
  c.beginPath(); c.moveTo(0, 220); for (let x = 0; x <= 600; x += 20) c.lineTo(x, 196 - Math.sin(x * 0.04) * 6); c.lineTo(600, 220); c.fill();
  c.globalAlpha = 1;
  // coral clumps
  for (let k = 0; k < 9; k++) {
    c.fillStyle = CORAL[k % CORAL.length];
    const x = 30 + k * 68, h = 24 + ((k * 37) % 30);
    for (let b = 0; b < 3; b++) { c.beginPath(); c.roundRect(x + b * 9 - 9, 200 - h + b * 6, 8, h - b * 6, 4); c.fill(); }
  }
  const n = Math.min(fishFreed, 60);
  const r = rng(fishFreed + 7);
  for (let k = 0; k < n; k++) drawFish({ x: 20 + r() * 560, y: 20 + r() * 150, vx: r() > 0.5 ? 1 : -1, vy: 0, size: 6 + r() * 6, hue: Math.floor(r() * CORAL.length), turtle: false, phase: r() * 6, free: true }, 0, c);
  for (let k = 0; k < Math.min(turtles, 6); k++) drawFish({ x: 80 + r() * 440, y: 40 + r() * 110, vx: r() > 0.5 ? 1 : -1, vy: 0, size: 18, hue: 0, turtle: true, phase: 0, free: true }, 0, c);
  c.font = "700 16px 'Trebuchet MS', sans-serif"; c.fillStyle = "rgba(230,255,251,0.85)"; c.textAlign = "left";
  c.fillText(n ? `Your reef: ${fishFreed} fish${turtles ? ` and ${turtles} turtle${turtles > 1 ? "s" : ""}` : ""}` : "No fish freed this time. Clear a line to free some!", 14, 26);
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  draw(now / 1000, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Menus ----------
function setPaused(p: boolean) {
  if (state !== "play" && state !== "paused") return;
  state = p ? "paused" : "play";
  drag = null;
  $("pause").hidden = !p;
}
$("btn-pause").addEventListener("click", () => setPaused(state === "play"));
$("btn-resume").addEventListener("click", () => setPaused(false));
$("btn-restart").addEventListener("click", () => start(mode));
$("btn-end").addEventListener("click", () => { $("pause").hidden = true; state = "play"; gameOver(); });
$("btn-classic").addEventListener("click", () => { unlockAudio(); start("classic"); });
$("btn-daily").addEventListener("click", () => { unlockAudio(); start("daily"); });
$("btn-again").addEventListener("click", () => start(mode));
$("btn-menu").addEventListener("click", () => { $("over").hidden = true; state = "menu"; showMenu(); });
addEventListener("blur", () => setPaused(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
addEventListener("keydown", (e) => { if (e.key === "p" || e.key === "P" || e.key === "Escape") { setPaused(state === "play"); e.preventDefault(); } });

function showMenu() {
  const d = store.get<number>(`daily:${todayKey()}`, 0);
  $("daily-note").textContent = d ? `Today's best: ${d.toLocaleString("en-GB")}` : "Same pieces for everyone today";
  $("start").hidden = false;
  $("hud").hidden = true;
  // a few fish for the menu
  if (!fish.length) { const L = layoutNow(); for (let k = 0; k < 8; k++) spawnFish(Math.random() * L.W, 80 + Math.random() * (L.H - 120), k === 0); }
}

const muteBtns = document.querySelectorAll<HTMLButtonElement>(".mute");
const paintMute = () => muteBtns.forEach((b) => { b.textContent = isMuted() ? "🔇" : "🔊"; b.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on"); });
muteBtns.forEach((b) => b.addEventListener("click", () => { unlockAudio(); setMuted(!isMuted()); paintMute(); }));
paintMute();
showMenu();

declare global { interface Window { __game: unknown } }
window.__game = {
  get state() { return state; },
  get score() { return score; },
  get tray() { return tray; },
  board,
  layout: layoutNow,
  place: (i: number, r: number, c: number) => fits(tray[i].shape, r, c) && (place(i, r, c), true),
  fits,
  shapes: SHAPES,
};
