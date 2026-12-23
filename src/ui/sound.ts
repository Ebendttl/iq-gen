/**
 * Pencil and scanner sounds, made from filtered noise. Off until the visitor
 * turns them on, and never remembered: a page should not start making noise.
 */
let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let hum: GainNode | null = null;
let on = false;
let last = 0;

export async function setSound(next: boolean): Promise<void> {
  on = next;
  if (!on) {
    await context?.suspend();
    return;
  }
  if (!context) {
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  await context.resume();
  scratch();
}

/** One bubble filled in: two or three quick strokes. `length` is in seconds. */
export function scratch(length = 0.13): void {
  if (!on || !context || !noise) return;
  const now = context.currentTime;
  if (now - last < 0.045) return;
  last = now;
  const source = context.createBufferSource();
  const paper = context.createBiquadFilter();
  const level = context.createGain();
  source.buffer = noise;
  paper.type = 'bandpass';
  paper.frequency.value = 2600 + Math.random() * 1400;
  paper.Q.value = 0.9;
  level.gain.setValueAtTime(0, now);
  const strokes = Math.max(2, Math.round(length / 0.05));
  for (let i = 0; i < strokes; i++) {
    const at = now + (i * length) / strokes;
    level.gain.linearRampToValueAtTime(0.09, at + length / strokes / 3);
    level.gain.linearRampToValueAtTime(0.012, at + length / strokes);
  }
  level.gain.linearRampToValueAtTime(0, now + length + 0.03);
  source.connect(paper).connect(level).connect(context.destination);
  source.start(now, Math.random() * 0.7, length + 0.05);
}

/** The scanner's motor, as loud as the light is moving. 0 to 1. */
export function scannerHum(speed: number): void {
  if (!on || !context) return;
  if (!hum) {
    hum = context.createGain();
    hum.gain.value = 0;
    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    for (const pitch of [92, 184.6, 277]) {
      const motor = context.createOscillator();
      motor.type = 'sawtooth';
      motor.frequency.value = pitch;
      motor.connect(low);
      motor.start();
    }
    low.connect(hum).connect(context.destination);
  }
  const now = context.currentTime;
  hum.gain.cancelScheduledValues(now);
  hum.gain.setTargetAtTime(0.035 * Math.min(1, speed), now, 0.05);
  hum.gain.setTargetAtTime(0, now + 0.12, 0.12);
}
