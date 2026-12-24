import { store } from "./store";

// Small synthesised blips. Nothing plays until the player has tapped once.
let ac: AudioContext | null = null;
let muted = store.get("muted", false);

export function unlockAudio() {
  if (ac) { if (ac.state === "suspended") void ac.resume(); return; }
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ac = new Ctor();
  } catch { ac = null; }
}
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; store.set("muted", m); }

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08, delay = 0, slide?: number) {
  if (!ac || muted) return;
  const t = ac.currentTime + Math.max(0, delay);
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const SCALE = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880];
export const sfx = {
  pick() { tone(520, 0.05, "sine", 0.04); },
  place() { tone(180, 0.09, "sine", 0.12, 0, 120); tone(900, 0.03, "triangle", 0.02); },
  bad() { tone(150, 0.12, "triangle", 0.05); },
  clear(n: number) { for (let k = 0; k < 4 + n; k++) tone(SCALE[Math.min(9, k + n)], 0.25, "sine", 0.06, k * 0.05); },
  turtle() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, "triangle", 0.05, i * 0.07)); },
  over() { tone(392, 0.4, "sine", 0.08, 0, 300); tone(294, 0.6, "sine", 0.07, 0.3, 220); },
};
