// Coral piece shapes as lists of [row, col] cells. Weighted so small pieces come more often.
export type Shape = { cells: [number, number][]; w: number; h: number; weight: number };

const raw: [string[], number][] = [
  [["#"], 2],
  [["##"], 3], [["#", "#"], 3],
  [["###"], 3], [["#", "#", "#"], 3],
  [["####"], 2], [["#", "#", "#", "#"], 2],
  [["#####"], 1], [["#", "#", "#", "#", "#"], 1],
  [["##", "##"], 3],
  [["###", "###", "###"], 1],
  [["##", "#."], 2], [["##", ".#"], 2], [["#.", "##"], 2], [[".#", "##"], 2],
  [["###", "#..", "#.."], 1], [["###", "..#", "..#"], 1], [["#..", "#..", "###"], 1], [["..#", "..#", "###"], 1],
  [["###", ".#."], 2], [[".#.", "###"], 2], [["#.", "##", "#."], 2], [[".#", "##", ".#"], 2],
  [["##.", ".##"], 2], [[".##", "##."], 2], [["#.", "##", ".#"], 2], [[".#", "##", "#."], 2],
  [["#..", "###"], 2], [["..#", "###"], 2], [["###", "#.."], 2], [["###", "..#"], 2],
  [["##", "#.", "#."], 2], [["##", ".#", ".#"], 2], [["#.", "#.", "##"], 2], [[".#", ".#", "##"], 2],
  [["#.", ".#"], 1], [[".#", "#."], 1],
];

export const SHAPES: Shape[] = raw.map(([rows, weight]) => {
  const cells: [number, number][] = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "#") cells.push([y, x]); }));
  return { cells, h: rows.length, w: rows[0].length, weight };
});

const TOTAL = SHAPES.reduce((s, p) => s + p.weight, 0);

export function pick(rand: () => number): number {
  let r = rand() * TOTAL;
  for (let i = 0; i < SHAPES.length; i++) { r -= SHAPES[i].weight; if (r <= 0) return i; }
  return 0;
}

// Small fast seeded RNG (mulberry32).
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CORAL = ["#ff6f61", "#ff9a5c", "#ffc857", "#f78fb3", "#c77dff", "#5ce1c6", "#7fd1ff"];
