/**
 * Joins the filmed shots with the soundtrack.
 *
 *   npx tsx scripts/film-cut.ts        public/demo/iq-gen-4k.mp4, iq-gen-1080p.mp4 and poster.jpg
 *
 * Run film.ts for every shot and film-sound.ts first. SHOTS_IN says where the shots are.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { endOf, FPS, LENGTH, SHOTS } from '../src/film/plan';

const from = resolve(process.env.SHOTS_IN ?? 'film/shots');
const only = process.argv[2];
const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });

SHOTS.forEach((s, i) => {
  const file = `${from}/${s.id}.mp4`;
  if (!existsSync(file)) throw new Error(`${file} is missing. Film it with: npx tsx scripts/film.ts shot ${s.id}`);
  const [width, frames] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,nb_frames', '-of', 'csv=p=0', file]).toString().split(',').map(Number);
  if (width !== 3840) throw new Error(`${s.id} is ${width} wide, not 4K.`);
  const wanted = Math.round(endOf(i) * FPS) - Math.round(s.from * FPS);
  if (frames !== wanted) throw new Error(`${s.id} has ${frames} frames and needs ${wanted}, so the sound would slip.`);
});
writeFileSync('film/list.txt', SHOTS.map((s) => `file '${from}/${s.id}.mp4'`).join('\n'));
mkdirSync('public/demo', { recursive: true });

// A little less bottom, a little more air, then the loudness video sites expect.
const master = 'bass=g=-3:f=110,treble=g=5:f=3800,loudnorm=I=-14:TP=-1:LRA=9,aresample=48000';
// The frames were photographed as JPEGs, which use an older colour matrix than HD video does.
const colour = 'in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv';
const tags = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];
const encode = (name: string, size: string, crf: number, preset: string) => {
  const file = `public/demo/${name}.mp4`;
  ffmpeg('-f', 'concat', '-safe', '0', '-i', 'film/list.txt', '-i', 'film/sound.wav', '-t', String(LENGTH), '-vf', `scale=${size}:flags=lanczos:${colour},format=yuv420p`, '-af', master, '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-g', String(FPS * 2), ...tags, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-threads', '6', file);
  console.log(`${file} ${(statSync(file).size / 1e6).toFixed(1)} MB`);
};
if (!only || only === '1080p') encode('iq-gen-1080p', '1920:1080', 18, 'slow');
if (!only || only === '4k') encode('iq-gen-4k', '3840:2160', 19, 'medium');
if (!only || only === 'poster') ffmpeg('-ss', '2.4', '-i', `${from}/title.mp4`, '-frames:v', '1', '-vf', `scale=1920:1080:flags=lanczos:in_color_matrix=bt601:in_range=tv:out_range=pc`, '-q:v', '2', 'public/demo/poster.jpg');
