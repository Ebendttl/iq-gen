/**
 * The film's soundtrack, made from nothing: every note, pencil scratch and scanner hum is computed here,
 * so there is no sample or licence to credit. It reads the same plan as the picture, so cuts land on beats.
 *
 *   npx tsx scripts/film-sound.ts      writes film/sound.wav (48 kHz, 24-bit, stereo)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { BAR, BEAT, LENGTH, startOf } from '../src/film/plan';

const RATE = 48000;
const total = Math.ceil(LENGTH * RATE);
type Bus = { l: Float32Array; r: Float32Array };
const bus = (): Bus => ({ l: new Float32Array(total), r: new Float32Array(total) });
const music = bus(); // ducks under the kick
const drums = bus();
const effects = bus();
const wet = bus(); // what the room hears

let seed = 20261223;
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const TAU = Math.PI * 2;

/** Adds one sound. `voice` gets seconds since its start. */
function add(to: Bus, at: number, length: number, gain: number, pan: number, room: number, voice: (t: number, i: number) => number): void {
  const from = Math.round(at * RATE);
  const left = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const right = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const n = Math.min(Math.round(length * RATE), total - from);
  for (let i = 0; i < n; i++) {
    const k = from + i;
    if (k < 0) continue;
    const s = voice(i / RATE, i);
    to.l[k]! += s * left;
    to.r[k]! += s * right;
    wet.l[k]! += s * left * room;
    wet.r[k]! += s * right * room;
  }
}

/** A two-pole filter whose cutoff can move. */
function filter() {
  let low = 0;
  let band = 0;
  return (x: number, cutoff: number, q = 0.7) => {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff, RATE / 6.5)) / RATE);
    low += f * band;
    const high = x - low - band / q;
    band += f * high;
    return { low, band, high };
  };
}

const ease = (t: number, a: number, b: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// ---------------------------------------------------------------- instruments

const kick = (at: number, gain = 0.9) => {
  add(drums, at, 0.42, gain, 0, 0.02, (t) => Math.sin(TAU * (47 * t + (105 / 34) * (1 - Math.exp(-34 * t)))) * Math.exp(-t * 9) * Math.min(1, t * 900) + noise() * 0.12 * Math.exp(-t * 420));
  kicks.push(at);
};
const kicks: number[] = [];

const clap = (at: number, gain = 0.5) => {
  const f = filter();
  add(drums, at, 0.3, gain, 0.05, 0.3, (t) => {
    const bursts = t < 0.03 ? Math.exp(-((t * 1000) % 10) / 3) : Math.exp(-(t - 0.03) * 21);
    return f(noise(), 1700, 1.6).band * bursts * 1.7;
  });
};

const hat = (at: number, gain: number, pan: number, open = false) => {
  const f = filter();
  add(drums, at, open ? 0.24 : 0.07, gain, pan, 0.04, (t) => f(noise(), 7200, 0.9).high * Math.exp(-t * (open ? 16 : 75)));
};

/** Plucked string with a felt edge: carries the tune. */
const pluck = (at: number, midi: number, gain: number, pan: number, bright = 1) => {
  const f = hz(midi);
  add(music, at, 1.6, gain, pan, 0.42, (t) => {
    const body = Math.exp(-t * 3.4);
    let s = 0;
    for (let h = 1; h <= 7; h++) s += (Math.sin(TAU * f * h * t * (1 + 0.00035 * h * h)) / h ** 1.35) * Math.exp(-t * (1.6 + h * 2.7) / bright);
    return s * body * Math.min(1, t * 700);
  });
};

const bass = (at: number, midi: number, length: number, gain = 0.34) => {
  const f = hz(midi);
  const low = filter();
  add(music, at, length + 0.08, gain, 0, 0, (t) => {
    const saw = 2 * ((f * t) % 1) - 1;
    const s = low(saw * 0.6 + Math.sin(TAU * f * t) * 0.9, 190 + 620 * Math.exp(-t * 11), 0.9).low;
    return s * Math.min(1, t * 260) * (1 - ease(t, length - 0.03, length + 0.07));
  });
};

const pad = (at: number, notes: readonly number[], length: number, gain: number, open: (t: number) => number) => {
  notes.forEach((midi, i) => {
    for (const [side, detune] of [[-0.75, 0.9965], [0.75, 1.0035]] as const) {
      const f = hz(midi) * detune;
      const low = filter();
      const phase = (i * 0.37 + (side > 0 ? 0.5 : 0)) % 1;
      add(music, at, length + 0.9, gain / notes.length, side, 0.5, (t) => {
        const saw = 2 * ((f * t + phase) % 1) - 1;
        return low(saw, open(at + t), 0.75).low * ease(t, 0, 0.35) * (1 - ease(t, length, length + 0.9));
      });
    }
  });
};

/** Graphite on paper: noise shaped by the stroke's speed, with the drag of the grain. */
const scratch = (at: number, strokes: number, length: number, gain: number, pan = 0.25) => {
  const tooth = filter();
  const wood = filter();
  add(effects, at, length, gain, pan, 0.08, (t) => {
    const p = (t / length) * strokes;
    const speed = Math.abs(Math.sin(p * Math.PI)) ** 0.7;
    const way = Math.floor(p) % 2 ? 1 : 0.84;
    const grain = noise() * (0.55 + 0.45 * Math.sin(TAU * 61 * t + 5 * Math.sin(TAU * 7 * t)));
    return (tooth(grain, (2300 + 1900 * speed) * way, 1.1).band * 0.9 + wood(grain, 520, 1.4).band * 0.35) * speed * Math.min(1, t * 90) * (1 - ease(t, length - 0.04, length));
  });
};

const whoosh = (at: number, length: number, gain: number, from = -0.6, to = 0.6) => {
  const f = filter();
  const g = filter();
  for (const side of [-1, 1]) {
    add(effects, at, length, gain, side, 0.35, (t) => {
      const p = t / length;
      const lean = 1 - Math.abs((from + (to - from) * p - side) / 2) * 0.8;
      return (side < 0 ? f : g)(noise(), 300 + 2600 * Math.sin(p * Math.PI) ** 2, 1.2).band * Math.sin(p * Math.PI) ** 2 * lean;
    });
  }
};

/** The big low note under a cut. */
const boom = (at: number, gain = 0.6) =>
  add(effects, at, 2.4, gain, 0, 0.35, (t) => Math.sin(TAU * (34 * t + (46 / 7) * (1 - Math.exp(-7 * t)))) * Math.exp(-t * 2.1) * Math.min(1, t * 300) + noise() * 0.1 * Math.exp(-t * 26));

const riser = (at: number, length: number, gain: number) => {
  const f = filter();
  add(effects, at, length, gain, 0, 0.4, (t) => {
    const p = t / length;
    return (f(noise(), 260 * 22 ** p, 2.2).band * 0.8 + Math.sin(TAU * 110 * length * (4 ** p / Math.log(4) / 1)) * 0.12) * p ** 2.4;
  });
};

/** One mark landing: a small dry tick with a pitch. */
const tick = (at: number, midi: number, gain: number, pan: number) =>
  add(effects, at, 0.28, gain, pan, 0.4, (t) => Math.sin(TAU * hz(midi) * t) * Math.exp(-t * 26) + noise() * 0.25 * Math.exp(-t * 600));

// ---------------------------------------------------------------- the score

// D minor, four bars round: Dm, B flat, F, C.
const CHORDS = [
  { root: 38, pad: [50, 57, 60, 65], tune: [74, 77, 81, 77] },
  { root: 34, pad: [50, 53, 58, 65], tune: [74, 77, 82, 77] },
  { root: 41, pad: [48, 53, 57, 65], tune: [72, 77, 81, 77] },
  { root: 36, pad: [48, 55, 60, 64], tune: [72, 76, 79, 76] },
] as const;
const bars = Math.round(LENGTH / BAR);
const bar = (id: Parameters<typeof startOf>[0]) => startOf(id) / BAR;
const cut = { title: bar('title'), questions: bar('questions'), scan: bar('scan'), marking: bar('marking'), walls: bar('walls'), inks: bar('inks'), end: bar('end') };

for (let b = 0; b < bars; b++) {
  const at = b * BAR;
  const chord = CHORDS[b % 4]!;
  // The scanner takes the band away as it takes the ink; marking brings it back.
  const scanned = b >= cut.scan && b < cut.marking;
  const full = b >= 4 && !scanned && b < bars - 2;
  const bright = b >= cut.marking ? 1 : 0.6;
  if (b >= 1) pad(at, chord.pad, BAR, scanned ? 0.2 : b < 4 ? 0.26 : 0.24, (t) => (scanned ? 420 : 700 + 1700 * bright + 260 * Math.sin(t * 0.8)));

  if (full) {
    for (let k = 0; k < 4; k++) {
      kick(at + k * BEAT);
      hat(at + (k + 0.5) * BEAT, 0.17, 0.3, k === 3);
      if (b >= 7) for (const q of [0.25, 0.75]) hat(at + (k + q) * BEAT, 0.07, -0.35);
    }
    clap(at + BEAT);
    clap(at + 3 * BEAT);
    for (const [k, up, len] of [[0, 0, 0.4], [0.75, 0, 0.2], [1.5, 12, 0.22], [2, 0, 0.4], [2.75, 0, 0.2], [3.5, 7, 0.25]] as const) bass(at + k * BEAT, chord.root + up, len * BEAT * 2);
  } else if (scanned) {
    bass(at, chord.root, BAR * 0.96, 0.17);
    add(drums, at, 0.3, 0.42, 0, 0.3, (t) => Math.sin(TAU * 52 * t) * Math.exp(-t * 14));
  } else if (b >= bars - 2) {
    bass(at, 38, BAR * 0.96, 0.24);
  }

  // The tune: eighths, answered a third of the way across the room.
  if (b >= 2) {
    const order = b % 2 ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, 2, 1, 2, 3, 2, 1, 2];
    const loud = scanned ? 0.08 : b < 4 ? 0.11 : 0.135;
    if (b < bars - 2)
      order.forEach((n, i) => {
        if (scanned && i % 2) return;
        const t = at + (i * BEAT) / 2;
        pluck(t, chord.tune[n]! - (b < cut.marking ? 12 : 0), loud * (i % 4 ? 0.75 : 1), i % 2 ? 0.45 : -0.45, scanned ? 0.5 : 1);
        if (b >= cut.marking && i % 2 === 0) pluck(t + BEAT * 0.75, chord.tune[n]!, loud * 0.28, i % 4 ? -0.8 : 0.8, 0.7);
      });
  }
}
// The last two bars rest on one open chord.
const rest = (bars - 2) * BAR;
[38, 50, 57, 62, 65, 69, 74].forEach((n, i) => pluck(rest + i * 0.045, n, 0.13, (i - 3) / 5, 1.6));

// ---------------------------------------------------------------- the pencil, the light, the cuts

// Same times as the writing in the opening shot.
scratch(0.35, 26, 1.75, 0.62);
[3.6, 4.12, 4.49, 4.86].forEach((t, i) => scratch(t, 6, 0.3, 0.4, -0.5 + i * 0.12));
whoosh(2.5, 2.2, 0.22, 0.4, -0.2);
riser(startOf('title') - 1.2, 1.2, 0.2);
boom(startOf('title'), 0.6);

const job = startOf('job');
whoosh(job, 1.5, 0.3, -0.8, 0.4);
boom(job, 0.5);
// "data analyst", a key each.
'data analyst'.split('').forEach((c, i) => c !== ' ' && scratch(job + 1.5 + i * 0.13, 3, 0.11, 0.24, -0.2 + i * 0.05));

for (let i = 0; i < 8; i++) tick(startOf('questions') + 0.35 + i * 0.15, 74 + [0, 3, 5, 7, 10, 12, 15, 17][i]!, 0.09, -0.4 + i * 0.1);
for (const t of [2.6, 2.9]) boom(startOf('questions') + t, 0.34);

// The scanner: a motor hum that crosses the sheet, with a bright edge.
const scan = startOf('scan');
riser(scan - 0.6, 1.3, 0.16);
{
  const f = filter();
  add(effects, scan + 0.7, 2.8, 0.13, 0, 0.3, (t) => {
    const env = ease(t, 0, 0.3) * (1 - ease(t, 2.3, 2.8));
    const motor = Math.sin(TAU * 98 * t + 0.6 * Math.sin(TAU * 49 * t)) * 0.5 + Math.sin(TAU * 196.6 * t) * 0.22 + Math.sin(TAU * 1568 * t) * 0.035;
    return (motor + f(noise(), 2400 + 1200 * Math.sin(t * 1.1), 3).band * 0.16) * env;
  });
}
[[3, 17], [5, 6], [9, 2], [12, 12], [15, 0], [19, 8]].forEach(([, n], i) => tick(scan + 1.15 + i * 0.36, 81 + (n! % 12), 0.06, -0.6 + i * 0.24));
riser(startOf('marking') - 2.4, 2.4, 0.3);

const marking = startOf('marking');
boom(marking, 0.75);
whoosh(marking, 1.4, 0.26);
// Answers landing, quicker and quicker, up the scale of D minor.
const SCALE = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];
for (let i = 0; i < 40; i++) {
  const p = (i / 40) ** 0.8;
  tick(marking + 0.35 + p * 3.1, SCALE[(i * 5) % SCALE.length]! + (i > 24 ? 12 : 0), 0.045, Math.sin(i * 2.4) * 0.7);
}
whoosh(marking + 3.6, 1.7, 0.3, 0, 0.7);
// The lines draw: one long climb.
SCALE.forEach((n, i) => pluck(marking + 5.4 + i * 0.115, n + 12, 0.045, -0.6 + i * 0.1, 0.8));
// Red pencil through the ones that failed.
for (let i = 0; i < 4; i++) scratch(marking + 7.5 + i * 0.33, 1, 0.26, 0.55, -0.55);
riser(startOf('walls') - 1.2, 1.2, 0.2);

const wallsAt = startOf('walls');
boom(wallsAt, 0.6);
whoosh(wallsAt + 0.5, 2.8, 0.24, -0.8, 0.8);
whoosh(wallsAt + 4.4, 1.2, 0.2, 0.5, -0.2);

for (let i = 1; i < 6; i++) {
  whoosh(startOf('inks') + i * BEAT * 1.25 - 0.15, 0.7, 0.2, i % 2 ? -0.6 : 0.6, 0);
  tick(startOf('inks') + i * BEAT * 1.25 - 0.1, 74 + i * 3, 0.12, 0);
}
for (let i = 0; i < 4; i++) whoosh(startOf('phones') + 0.2 + i * 0.16, 0.8, 0.16, -0.75 + i * 0.5, -0.75 + i * 0.5);

const end = startOf('end');
boom(end, 0.5);
whoosh(end + 3.1, 1.3, 0.34, 0.6, 0);
boom(end + 3.75, 0.8);

// ---------------------------------------------------------------- mix

// The music breathes with the kick.
const duck = new Float32Array(total).fill(1);
for (const k of kicks) {
  const from = Math.round(k * RATE);
  for (let i = 0; i < RATE * 0.32 && from + i < total; i++) duck[from + i] = Math.min(duck[from + i]!, 0.52 + 0.48 * ease(i / RATE, 0.02, 0.3));
}

/** A room: eight damped echoes a side, smeared by two short all-passes. */
function reverb(input: Float32Array, spread: number): Float32Array {
  const out = new Float32Array(total);
  for (const length of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) {
    const line = new Float32Array(Math.round((length + spread) * 1.45));
    let at = 0;
    let damp = 0;
    for (let i = 0; i < total; i++) {
      const y = line[at]!;
      damp = y * 0.72 + damp * 0.28;
      line[at] = input[i]! + damp * 0.86;
      at = at + 1 === line.length ? 0 : at + 1;
      out[i] = out[i]! + y * 0.125;
    }
  }
  for (const length of [556, 225]) {
    const line = new Float32Array(length + spread);
    let at = 0;
    for (let i = 0; i < total; i++) {
      const held = line[at]!;
      line[at] = out[i]! + held * 0.5;
      out[i] = held - out[i]!;
      at = at + 1 === line.length ? 0 : at + 1;
    }
  }
  return out;
}
const room = { l: reverb(wet.l, 0), r: reverb(wet.r, 23) };

const mixed = [new Float32Array(total), new Float32Array(total)] as const;
let peak = 0;
for (const [side, key] of (['l', 'r'] as const).entries()) {
  let before = 0;
  let kept = 0;
  for (let i = 0; i < total; i++) {
    const t = i / RATE;
    const dry = music[key][i]! * duck[i]! + drums[key][i]! * 0.62 + effects[key][i]! * 0.9 + room[key][i]! * 0.42;
    // Nothing below hearing, then a gentle ceiling.
    kept = 0.9975 * (kept + dry - before);
    before = dry;
    const s = Math.tanh(kept * 0.95) * (1 - ease(t, LENGTH - 1.6, LENGTH - 0.05));
    mixed[side]![i] = s;
    peak = Math.max(peak, Math.abs(s));
  }
}

const data = Buffer.alloc(44 + total * 6);
data.write('RIFF', 0);
data.writeUInt32LE(36 + total * 6, 4);
data.write('WAVEfmt ', 8);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(2, 22);
data.writeUInt32LE(RATE, 24);
data.writeUInt32LE(RATE * 6, 28);
data.writeUInt16LE(6, 32);
data.writeUInt16LE(24, 34);
data.write('data', 36);
data.writeUInt32LE(total * 6, 40);
const level = 0.89 / peak;
for (let i = 0; i < total; i++) for (const side of [0, 1] as const) data.writeIntLE(Math.round(mixed[side][i]! * level * 8388607), 44 + i * 6 + side * 3, 3);
mkdirSync('film', { recursive: true });
writeFileSync('film/sound.wav', data);
console.log(`film/sound.wav, ${LENGTH}s, peak before levelling ${peak.toFixed(2)}`);
