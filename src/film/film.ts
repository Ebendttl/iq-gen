import type { RunEvent } from '../engine/events';
import { buildTimeline } from '../replay/timeline';
import { wallsOf } from '../replay/walls';
import { createPainter, NONE_SCANNED, type Bubble, type Palette } from '../ui/bubbles';
import { createPencil } from '../ui/pencil';
import { createWallScene } from '../ui/wallScene';
import { BEAT, endOf, SHOTS, type Shot } from './plan';
import { clamp, inOut, line, make, mix, outExpo, plate, soft, span, type Plate } from './tools';

export interface Film {
  /** Builds the shots that will be filmed. Loading an app frame takes real time, so only what is needed. */
  load(ids: readonly string[]): Promise<void>;
  /** Runs once the app frames have settled. */
  ready(): void;
  frame(seconds: number): void;
}

/** `t` is seconds into the shot, `T` seconds into the film. */
interface Reel {
  frame(t: number, T: number): void;
  ready?(): void;
  plates?: Plate[];
}

const INK = { orange: '#e8642a', green: '#2fb37c', blue: '#6496ff', yellow: '#f7bd1a' };
const PRINT = '#c94f18';
const NAVY = '#131422';
const LETTERS = 26;
const COLUMNS = 32;

const letterAt = (text: string, column: number) => {
  const code = (text.toUpperCase().charCodeAt(column) || 32) - 65;
  return code >= 0 && code < LETTERS ? code : -1;
};

export function createFilm(root: HTMLElement, events: readonly RunEvent[]): Film {
  const timeline = buildTimeline(events);
  const final = timeline.states.at(-1)!;
  const walls = wallsOf(events);
  const family = getComputedStyle(root).fontFamily;
  const mono = `${getComputedStyle(root).getPropertyValue('--font-boxes')}, monospace`;
  const palette: Palette = { print: PRINT, hole: '#ffffff', mark: NAVY, light: '#f4f5ff', tint: '#ff8142', dropout: true, letterFont: family };

  /** Where a bubble sits on the full-width sheet. */
  const TOP = 118;
  const cell = { w: 1920 / COLUMNS, h: (1080 - TOP - 8) / LETTERS };
  const spot = (column: number, row: number) => ({ x: (column + 0.5) * cell.w, y: TOP + (row + 0.5) * cell.h });

  const boxesFor = (parent: HTMLElement) => {
    const el = make('div', 'boxes', parent);
    el.style.cssText = 'left:0;top:14px;width:1920px';
    return { el, cells: Array.from({ length: COLUMNS }, () => make('span', '', el)) };
  };

  const build: Record<Shot['id'], (el: HTMLElement) => Reel> = {
    /** One bubble, close up, being filled in. Then the whole sheet around it. */
    hook(el) {
      el.style.background = INK.orange;
      const canvas = make('canvas', 'fill', el);
      const fine = devicePixelRatio;
      canvas.width = 1920 * fine;
      canvas.height = 1080 * fine;
      // Drawn by the processor: far quicker than software 3D for this many outlines.
      const pen = canvas.getContext('2d', { willReadFrequently: true })!;
      const one = line(el, 'navy', 'Anyone can sound good');
      const two = line(el, 'navy', 'in an interview.');
      one.el.style.cssText += 'left:96px;top:209px;width:860px;font-size:184px';
      two.el.style.cssText += 'left:96px;top:540px;width:860px;font-size:184px';
      const pencilCanvas = make('canvas', 'fill', el);
      let closeness = 3;
      const pencil = createPencil(pencilCanvas, '#1b1d3a', '#ffd9b0', () => devicePixelRatio * closeness);
      const text = 'IQ GEN';
      // The first letter takes two bars; the rest are written as the camera pulls away.
      const starts = [0.35, 0, 3.75, 4.12, 4.49, 4.86].map((s, i) => (i === 1 ? 3.6 : s));
      const lasts = [1.75, 0.3, 0.3, 0.3, 0.3, 0.3];
      const hatch = Array.from({ length: 27 }, (_, i) => {
        const p = i / 26;
        const reach = Math.sqrt(Math.max(0.04, 1 - (p * 2 - 1) ** 2)) * (0.98 + 0.07 * Math.sin(i * 5.1));
        const side = i % 2 ? 1 : -1;
        return { x: side * reach * 24.5 + (p - 0.5) * 7, y: (p * 2 - 1) * 14.6 - side * 1.9 };
      });
      const along = (p: number) => {
        const f = clamp(p) * (hatch.length - 1);
        const i = Math.min(hatch.length - 2, Math.floor(f));
        return { x: mix(hatch[i]!.x, hatch[i + 1]!.x, f - i), y: mix(hatch[i]!.y, hatch[i + 1]!.y, f - i) };
      };
      return {
        frame(t) {
          const pull = inOut(span(t, 2.5, 4.7));
          const zoom = 14.5 * (1 / 14.5) ** pull * (1 + 0.035 * (1 - pull) * soft(span(t, 0, 2.7)));
          const macro = spot(0, letterAt(text, 0));
          // Pulling away, the camera keeps to the left of the sheet, where the name is being written.
          const leave = soft(clamp(pull / 0.6));
          const cx = mix(macro.x - 26, 960 / zoom, leave);
          const cy = mix(macro.y - 1, clamp(480, 540 / zoom, 1080 - 540 / zoom), leave);
          const toScreen = (x: number, y: number) => ({ x: (x - cx) * zoom + 960, y: (y - cy) * zoom + 540 });
          pen.setTransform(1, 0, 0, 1, 0, 0);
          pen.clearRect(0, 0, canvas.width, canvas.height);
          pen.setTransform(fine * zoom, 0, 0, fine * zoom, fine * (960 - cx * zoom), fine * (540 - cy * zoom));
          pen.textAlign = 'center';
          pen.textBaseline = 'middle';
          pen.lineJoin = 'round';
          pen.lineCap = 'round';
          let tip: { x: number; y: number; down: boolean } | null = null;
          for (let c = 0; c < COLUMNS; c++) {
            for (let r = 0; r < LETTERS; r++) {
              const at = spot(c, r);
              const s = toScreen(at.x, at.y);
              if (s.x < -30 * zoom || s.x > 1920 + 30 * zoom || s.y < -20 * zoom || s.y > 1080 + 20 * zoom) continue;
              pen.fillStyle = '#ffffff';
              pen.beginPath();
              pen.ellipse(at.x, at.y, 25.8, 15.5, 0, 0, Math.PI * 2);
              pen.fill();
              pen.fillStyle = PRINT;
              pen.font = `600 24px ${family}`;
              pen.fillText(String.fromCharCode(65 + r), at.x, at.y + 1.5);
              if (letterAt(text, c) !== r) continue;
              const p = span(t, starts[c]!, starts[c]! + lasts[c]!);
              if (p <= 0) continue;
              pen.save();
              pen.translate(at.x, at.y);
              const last = p * (hatch.length - 1);
              // Three passes of graphite, each a little off the last.
              for (const [dx, dy, width, alpha] of [[0, 0, 3.1, 0.8], [0.5, 0.35, 1.7, 0.75], [-0.45, 0.6, 0.8, 0.9]] as const) {
                pen.strokeStyle = `rgb(19 20 34 / ${alpha})`;
                pen.lineWidth = width;
                pen.beginPath();
                pen.moveTo(hatch[0]!.x + dx, hatch[0]!.y + dy);
                for (let i = 1; i <= last; i++) pen.lineTo(hatch[i]!.x + dx, hatch[i]!.y + dy);
                const end = along(p);
                pen.lineTo(end.x + dx, end.y + dy);
                pen.stroke();
              }
              pen.restore();
              if (p < 1) {
                const now = along(p);
                tip = { x: at.x + now.x, y: at.y + now.y, down: true };
              }
            }
          }
          // The boxes along the top, in the same drawing so the camera moves them as one sheet.
          pen.font = `700 46px ${mono}`;
          for (let c = 0; c < COLUMNS; c++) {
            const left = toScreen(c * cell.w, 14);
            if (left.y + 92 * zoom < 0 || left.x > 1920 || left.x + cell.w * zoom < 0) continue;
            pen.fillStyle = '#ffffff';
            pen.fillRect(c * cell.w, 14, cell.w - 3, 92);
            if (t <= (starts[c] ?? Infinity) + (lasts[c] ?? 0) * 0.3) continue;
            pen.fillStyle = NAVY;
            pen.fillText(text[c] ?? '', (c + 0.5) * cell.w - 1.5, 62);
          }

          // The pencil is drawn at the camera's scale: three times life size close up.
          closeness = mix(3, 1, pull);
          pencil.resize(1920 / closeness, 1080 / closeness);
          if (!tip) {
            const next = starts.findIndex((s, i) => i !== 1 && t < s);
            const c = next < 0 ? 5 : next;
            const at = spot(c, letterAt(text, c));
            tip = next < 0 ? { x: at.x + 700, y: at.y - 700, down: false } : { x: at.x + hatch[0]!.x, y: at.y + hatch[0]!.y, down: false };
          }
          const s = toScreen(tip.x, tip.y);
          pencil.follow({ x: s.x / closeness, y: s.y / closeness }, tip.down ? 0 : 26);
          one.at(t, 0.5, 2.25);
          two.at(t, 1.2, 2.3);
        },
      };
    },

    /** The sheet slides aside for the name and the line. */
    title(el) {
      el.style.background = INK.orange;
      const sheet = make('div', 'fill', el);
      const canvas = make('canvas', 'sheet', sheet);
      const painter = createPainter(canvas, palette);
      painter.resize(1920, 1080);
      const boxes = boxesFor(sheet);
      const text = 'IQ GEN';
      boxes.cells.forEach((b, i) => (b.textContent = text[i] ?? ''));
      const cover = make('div', 'fill', el);
      cover.style.background = INK.orange;
      const logo = make('div', 'logo navy', el, 'IQ Gen');
      make('i', '', logo);
      logo.style.cssText += 'left:100px;top:120px;font-size:150px';
      const a = line(el, 'navy', 'Interview questions, marked like an exam');
      a.el.style.cssText += 'left:100px;top:370px;width:1000px;font-size:176px';
      const bubbles: Bubble[] = [];
      for (let c = 0; c < COLUMNS; c++)
        for (let r = 0; r < LETTERS; r++) {
          const on = letterAt(text, c) === r;
          bubbles.push({ ...spot(c, r), rx: 25.8, ry: 15.5, ring: 1, fill: on ? 0.96 : 0, drawn: on ? 1 : 0, letter: r, seed: ((c * 73 + r * 151) % 97) / 97, dashed: 0, tint: 0 });
        }
      return {
        frame(t) {
          painter.paint(bubbles, NONE_SCANNED);
          const p = inOut(span(t, 0, 1.1));
          sheet.style.transform = `translateX(${p * 1130}px) scale(${1 + 0.05 * p})`;
          cover.style.clipPath = `inset(0 ${1920 - p * 1096}px 0 0)`;
          const up = outExpo(span(t, 0.45, 1.2));
          logo.style.clipPath = 'inset(0 -20px -20px -20px)';
          logo.style.transform = `translateX(${(1 - up) * -90}px)`;
          logo.style.opacity = String(span(t, 0.45, 0.75));
          a.at(t, 0.75);
          const out = inOut(span(t, 3.05, 3.6));
          el.style.transform = `translateY(${-out * 1080}px)`;
        },
      };
    },

    /** The real page in a window, with the pencil writing what is typed. */
    job(el) {
      el.style.background = NAVY;
      const space = make('div', 'space', el);
      const browser = make('div', 'browser', space);
      const bar = make('div', 'browser__bar', browser);
      for (let i = 0; i < 3; i++) make('i', '', bar);
      const page = plate(browser, 1440, 810);
      // The corner goes dark so the type never fights the app behind it.
      make('div', 'fill corner', el);
      const say = ['Type a job title.', 'Say it.', 'Or fill in the bubbles.'].map((s) => {
        const l = line(el, '', s);
        l.el.style.cssText += 'left:100px;top:760px;width:900px;font-size:150px';
        return l;
      });
      const title = 'data analyst';
      let shown = -1;
      return {
        plates: [page],
        ready: () => page.title(''),
        frame(t) {
          const chars = Math.floor(clamp((t - 1.5) / 0.13, 0, title.length));
          if (chars !== shown) {
            shown = chars;
            page.title(title.slice(0, chars));
          }
          const arrive = outExpo(span(t, 0, 1.6));
          const drift = soft(span(t, 0.8, 7.2));
          browser.style.left = '430px';
          browser.style.top = '92px';
          browser.style.transform = `translate3d(${mix(220, mix(40, -60, drift), arrive)}px, ${mix(900, mix(0, -26, drift), arrive)}px, ${mix(-500, mix(20, 230, drift), arrive)}px) rotateX(${mix(38, mix(9, 4, drift), arrive)}deg) rotateY(${mix(-34, mix(-19, -9, drift), arrive)}deg) rotateZ(${mix(8, mix(2.4, 0.6, drift), arrive)}deg)`;
          say[0]!.at(t, 1.2, 3.1);
          say[1]!.at(t, 3.6, 4.6);
          say[2]!.at(t, 4.9, 6.6);
        },
      };
    },

    /** Eight real questions from the sample run. Two are there to fail. */
    questions(el) {
      el.style.background = NAVY;
      const big = line(el, '', 'Eight questions.');
      const two = line(el, '', 'Two are planted to fail.');
      big.el.style.cssText += 'left:110px;top:70px;width:1700px;font-size:170px';
      two.el.style.cssText += 'left:110px;top:70px;width:1700px;font-size:170px;color:#ff8142';
      const rows = final.questions.map((q, i) => {
        const row = make('div', 'asked', el);
        row.style.top = `${256 + i * 95}px`;
        make('b', '', row, q.id.slice(1));
        make('p', '', row, q.text);
        return { row, flag: q.source === 'control' ? make('em', '', row, 'Planted') : null };
      });
      return {
        frame(t) {
          big.at(t, 0.1, 2.1);
          two.at(t, 2.4);
          rows.forEach(({ row, flag }, i) => {
            const p = outExpo(span(t, 0.35 + i * 0.15, 1.35 + i * 0.15));
            row.style.transform = `translateX(${(1 - p) * 700}px)`;
            const dim = span(t, 2.4, 2.8);
            row.style.opacity = String(span(t, 0.35 + i * 0.15, 0.6 + i * 0.15) * (flag ? 1 : 1 - 0.72 * dim));
            if (flag) flag.style.transform = `scale(${outExpo(span(t, 2.6 + (i ? 0.3 : 0), 3.1 + (i ? 0.3 : 0)))})`;
          });
          el.style.opacity = '1';
        },
      };
    },

    /** The scanner's light takes the ink away and leaves the marks. */
    scan(el) {
      el.style.background = INK.orange;
      const dark = make('div', 'fill', el);
      dark.style.background = NAVY;
      const canvas = make('canvas', 'sheet', el);
      const painter = createPainter(canvas, palette);
      painter.resize(1920, 1080);
      const boxes = boxesFor(el);
      const text = 'CUSTOMER SUCCESS MANAGER';
      boxes.cells.forEach((b, i) => (b.textContent = text[i] ?? ''));
      const a = line(el, '', 'The scanner can’t see the ink.');
      const b = line(el, '', 'The marker can’t see who’s bluffing.');
      for (const l of [a, b]) l.el.style.cssText += 'left:100px;top:600px;width:1500px;font-size:200px';
      const light = make('div', 'light', el);
      return {
        frame(t) {
          const push = 1 + 0.06 * soft(span(t, 0, 7.2));
          const y = mix(1130, -190, inOut(span(t, 0.7, 3.5)) * 0.35 + span(t, 0.7, 3.5) * 0.65);
          const bubbles: Bubble[] = [];
          for (let c = 0; c < COLUMNS; c++)
            for (let r = 0; r < LETTERS; r++) {
              const on = letterAt(text, c) === r;
              const at = spot(c, r);
              const since = y - at.y;
              // Marks flare as the light reaches them, then drift.
              // Marks behind the type step back while it is up.
              const under = on && at.y > 560 && at.x < 1560 ? soft(span(t, 2.2, 2.6)) * (1 - soft(span(t, 6.7, 7))) : 0;
              const flare = on && since < 0 ? Math.exp(since / 130) : 0;
              const late = soft(span(t, 3.4, 7.2));
              bubbles.push({
                x: 960 + (at.x - 960) * push,
                y: 540 + (at.y - 540) * push - (on ? late * (((c * 37) % 60) + 10) : 0),
                rx: 25.8 * push * (1 + 0.35 * flare),
                ry: 15.5 * push * (1 + 0.35 * flare),
                ring: 1,
                fill: on ? 0.96 * (1 - 0.88 * under) : 0,
                drawn: on ? 1 : 0,
                letter: r,
                seed: ((c * 73 + r * 151) % 97) / 97,
                dashed: 0,
                tint: 0,
              });
            }
          painter.paint(bubbles, y);
          dark.style.clipPath = `inset(${clamp(y, 0, 1080)}px 0 0 0)`;
          boxes.el.style.transform = `scale(${push})`;
          boxes.el.style.transformOrigin = '960px 526px';
          boxes.el.style.clipPath = `inset(0 0 ${clamp(106 - y, 0, 200)}px 0)`;
          light.style.top = `${y}px`;
          light.style.visibility = y < -185 || y > 1125 ? 'hidden' : 'visible';
          a.at(t, 2.3, 4.45);
          b.at(t, 4.85, 6.75);
        },
      };
    },

    /** The real replay, full frame: marks fill in, lift, and turn into lines. */
    marking(el) {
      el.style.background = NAVY;
      const space = make('div', 'space', el);
      const hold = make('div', 'fill', space);
      const page = plate(hold, 1600, 900);
      page.frame.style.cssText = 'transform-origin:0 0;transform:scale(1.2)';
      const first = timeline.moments[0]!;
      const start = timeline.rounds[0]!.start;
      const last = timeline.moments.at(-1)!;
      return {
        plates: [page],
        ready() {
          page.scrollTo(page.topOf('.stage'));
          page.replay(start);
        },
        frame(t) {
          // Two rounds of film time: round 1 in full, then the end.
          const seconds =
            t < 3.6 ? mix(start, first.lift, span(t, 0.3, 3.6)) : t < 5.4 ? mix(first.lift, first.settled, span(t, 3.6, 5.4)) : t < 7 ? mix(first.settled, first.drawn, span(t, 5.4, 6.8)) : t < 9 ? mix(first.drawn, first.struck, span(t, 7.4, 8.8)) : mix(last.settled, timeline.duration, span(t, 9, 11));
          page.replay(seconds);
          page.scrollTo(page.topOf('.stage'));
          const arrive = outExpo(span(t, 0, 1.5));
          const near = soft(span(t, 4.2, 7)) - soft(span(t, 9, 10.6));
          hold.style.transformOrigin = '78% 52%';
          hold.style.transform = `translate3d(0, ${(1 - arrive) * 420}px, ${mix(-900, 0, arrive)}px) rotateX(${(1 - arrive) * 48 + 0}deg) scale(${1 + 0.2 * near})`;
          el.style.opacity = String(span(t, 0, 0.25));
        },
      };
    },

    /** The lines of the plot, stood up and flown past. */
    walls(el) {
      el.style.background = NAVY;
      const canvas = make('canvas', 'fill', el);
      const labels = make('div', 'labels', el);
      const names = new Map<string, HTMLElement>();
      for (const w of walls) {
        const b = make('b', '', labels, w.id.slice(1));
        if (w.out !== null) b.dataset.out = '';
        names.set(w.id, b);
      }
      for (const [key, text] of [['bluffers', 'Bluffers'], ['little', 'Did a little'], ['all', 'Did it all']] as const) {
        const s = make('span', '', labels, text);
        if (key === 'bluffers') s.style.color = '#ff8142';
        names.set(key, s);
      }
      const scene = createWallScene(canvas, walls, { ink: '#ff8142', light: '#f4f5ff', line: '#34375a' }, false, (key, x, y) => {
        names.get(key)!.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -50%)`;
      });
      scene.resize(1920, 1080);
      for (const layer of [canvas, labels]) layer.style.translate = '0 -34px';
      const a = line(el, '', 'A good question is a cliff.');
      a.el.style.cssText += 'left:100px;top:80px;width:1000px;font-size:148px';
      const b = line(el, '', 'This one climbs.');
      b.el.style.cssText += 'left:100px;top:64px;width:1100px;font-size:120px';
      const best = walls.at(-1)!;
      let yaw = 0;
      let tilt = 0;
      return {
        frame(t) {
          scene.turn(soft(span(t, 0.5, 3.6)));
          const wantYaw = 0.62 * Math.sin(span(t, 1.6, 7.2) * Math.PI * 1.5 - Math.PI / 2) * soft(span(t, 1.4, 3.2));
          const wantTilt = -0.12 * soft(span(t, 3.2, 5.2)) + 0.1 * soft(span(t, 5.6, 7.2));
          scene.drag((wantYaw - yaw) / 0.006, (wantTilt - tilt) / 0.004);
          yaw = wantYaw;
          tilt = wantTilt;
          scene.zoom(mix(0.88, 1.06, soft(span(t, 0, 7.2))));
          scene.select(t > 4.6 ? best.id : null);
          labels.style.opacity = String(span(t, 0.8, 1.6));
          for (const w of walls) names.get(w.id)!.style.opacity = t > 4.6 && w.id !== best.id ? String(mix(1, 0.2, span(t, 4.6, 5))) : '1';
          a.at(t, 0.35, 4.1);
          b.at(t, 4.75, 6.6);
        },
      };
    },

    /** Each beat, another ink spreads from the button that was pressed. */
    inks(el) {
      const looks = [['orange', 'paper'], ['green', 'paper'], ['blue', 'paper'], ['yellow', 'paper'], ['orange', 'scanner'], ['blue', 'scanner']] as const;
      const plates = looks.map(() => {
        const p = plate(el, 1600, 900, '?nowebgl');
        p.frame.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(1.2)';
        return p;
      });
      let from: { x: number; y: number }[] = [];
      return {
        plates,
        ready() {
          plates.forEach((p, i) => p.theme(looks[i]![0], looks[i]![1]));
          from = looks.map(([ink, view]) => {
            const r = plates[0]!.find(view === 'scanner' ? '.tool' : `.ink[data-ink='${ink}']`).getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          });
        },
        frame(t) {
          plates.forEach((p, i) => {
            if (i === 0) return;
            const spread = soft(span(t, i * BEAT * 1.25 - 0.15, i * BEAT * 1.25 + 0.75)) ** 1.5;
            p.frame.style.clipPath = `circle(${spread * 1900}px at ${from[i]?.x ?? 0}px ${from[i]?.y ?? 0}px)`;
          });
        },
      };
    },

    /** Four phones, four inks, four parts of the page. */
    phones(el) {
      el.style.background = NAVY;
      const inks = ['orange', 'green', 'blue', 'yellow'] as const;
      const bands = inks.map((ink, i) => {
        const b = make('div', 'band', el);
        b.style.cssText = `left:${i * 480}px;width:481px;background:${INK[ink]}`;
        return b;
      });
      const space = make('div', 'space', el);
      const phones = inks.map((_, i) => {
        const shell = make('div', 'phone', space);
        shell.style.left = `${i * 480 + 33}px`;
        shell.style.top = '106px';
        return { shell, page: plate(shell, 390, 844) };
      });
      const first = timeline.moments[0]!;
      return {
        plates: phones.map((p) => p.page),
        ready() {
          phones.forEach(({ page }, i) => page.theme(inks[i]!, 'scanner'));
          phones[1]!.page.scrollTo(phones[1]!.page.topOf('.stage'));
          phones[2]!.page.scrollTo(phones[2]!.page.topOf('.walls') + 200);
          phones[3]!.page.scrollTo(phones[3]!.page.topOf('.left') - 60);
        },
        frame(t) {
          bands.forEach((b, i) => (b.style.transform = `translateY(${(1 - outExpo(span(t, i * 0.12, 0.9 + i * 0.12))) * (i % 2 ? -100 : 100)}%)`));
          phones.forEach(({ shell }, i) => {
            const p = outExpo(span(t, 0.35 + i * 0.16, 1.6 + i * 0.16));
            const sway = Math.sin(t * 0.9 + i * 1.1);
            shell.style.transform = `translate3d(0, ${mix(1150, sway * 9, p)}px, ${mix(-600, 0, p)}px) rotateY(${mix(70, sway * 7, p)}deg) rotateX(${mix(20, 2, p)}deg)`;
          });
          phones[0]!.page.scrollTo(soft(span(t, 1.8, 5.2)) * 330);
          phones[1]!.page.replay(mix(first.lift - 0.4, first.struck, span(t, 1.2, 5.2)));
          phones[2]!.page.scrollTo(phones[2]!.page.topOf('.walls') + soft(span(t, 0.8, 3)) * 640);
          phones[3]!.page.scrollTo(phones[3]!.page.topOf('.left') - 60 + soft(span(t, 1.8, 5.2)) * 420);
        },
      };
    },

    /** What is left, then the name. */
    end(el) {
      el.style.background = '#eef0f6';
      const kept = final.questions.filter((q) => final.droppedIn[q.id] === undefined);
      const count = line(el, 'navy', `${kept.length} questions left standing.`);
      count.el.style.cssText += 'left:110px;top:90px;width:1760px;font-size:170px';
      const rows = kept.map((q, i) => {
        const row = make('div', 'asked navy', el);
        row.style.top = `${350 + i * 212}px`;
        row.style.fontSize = '48px';
        row.style.gap = '56px';
        const n = make('b', '', row, q.id.slice(1));
        n.style.cssText = 'width:84px;font-size:150px;line-height:.8;color:#d9531b;font-stretch:74%';
        make('p', '', row, q.text);
        return row;
      });
      const over = make('div', 'fill', el);
      over.style.background = INK.orange;
      const logo = make('div', 'logo navy', over, 'IQ Gen');
      make('i', '', logo);
      logo.style.cssText += 'left:100px;top:250px;font-size:290px';
      const a = line(over, 'navy', 'Interview questions, marked like an exam.');
      a.el.style.cssText += 'left:108px;top:590px;width:1700px;font-size:92px';
      const by = make('p', 'note navy', over, 'Designed and built by Ebenezer Akinseinde');
      by.style.cssText += 'left:112px;top:770px;font-size:40px;font-weight:700';
      const honest = make('p', 'note navy', over, 'Shown with simulated candidates and sample data. The method is still being tested.');
      honest.style.cssText += 'left:112px;top:832px;font-size:32px';
      return {
        frame(t) {
          count.at(t, 0.1);
          rows.forEach((row, i) => {
            const p = outExpo(span(t, 0.5 + i * 0.3, 1.5 + i * 0.3));
            row.style.transform = `translateY(${(1 - p) * 160}px)`;
            row.style.opacity = String(span(t, 0.5 + i * 0.3, 0.8 + i * 0.3));
          });
          // The last cut is the bubble from the name, filling the screen.
          const p = inOut(span(t, 3.3, 4.3));
          over.style.clipPath = `circle(${p * 2300}px at 1420px 415px)`;
          const up = outExpo(span(t, 3.9, 5));
          logo.style.transform = `translateX(${(1 - up) * -160}px)`;
          logo.style.opacity = String(span(t, 3.9, 4.2));
          a.at(t, 4.2);
          by.style.opacity = String(soft(span(t, 5, 5.6)));
          honest.style.opacity = String(soft(span(t, 5.3, 5.9)));
          over.style.filter = `brightness(${1 - soft(span(t, 7.7, 8.4))})`;
        },
      };
    },
  };

  /** Shots that show the run's numbers or questions, and don't already carry the label. */
  const labelled = new Set<Shot['id']>(['questions', 'walls', 'end']);
  const reels = new Map<string, { shot: Shot; to: number; el: HTMLElement; reel: Reel }>();
  const tag = make('p', 'sample', root, 'Sample data, not a result');

  return {
    async load(ids) {
      try {
        localStorage.setItem('iq-gen-tour', JSON.stringify({ at: 0, finished: true, declined: false, version: 999 }));
        localStorage.removeItem('iq-gen-theme');
      } catch {
        // Only spares the film the tour's invitation.
      }
      await document.fonts.ready;
      SHOTS.forEach((shot, i) => {
        if (!ids.includes(shot.id)) return;
        const el = make('section', 'shot', root);
        reels.set(shot.id, { shot, to: endOf(i), el, reel: build[shot.id](el) });
      });
      const frames = [...reels.values()].flatMap((r) => r.reel.plates ?? []).map((p) => p.frame);
      await Promise.all(frames.map((f) => new Promise((done) => (f.contentDocument?.readyState === 'complete' && f.contentWindow?.location.href !== 'about:blank' ? done(0) : f.addEventListener('load', done, { once: true })))));
    },
    ready: () => reels.forEach(({ reel }) => reel.ready?.()),
    frame(seconds) {
      let numbers = false;
      for (const { shot, to, el, reel } of reels.values()) {
        const on = seconds >= shot.from && seconds < to;
        el.toggleAttribute('data-on', on);
        if (!on) continue;
        reel.frame(seconds - shot.from, seconds);
        // Moving in on the plot pushes the app's own label out of the picture.
        if (shot.id === 'marking' && seconds - shot.from > 4.2 && seconds - shot.from < 10.4) numbers = true;
        if (labelled.has(shot.id) && !(shot.id === 'end' && seconds - shot.from > 3.6)) numbers = true;
      }
      tag.style.display = numbers ? '' : 'none';
      // On the pale end sheet a pale label disappears.
      tag.toggleAttribute('data-dark', [...reels.values()].some((r) => r.shot.id === 'end' && seconds >= r.shot.from));
      // The 3D plot has its axis along the bottom, so there the label goes to the top.
      const top = [...reels.values()].some((r) => r.shot.id === 'walls' && seconds >= r.shot.from && seconds < r.to);
      tag.style.cssText += top ? 'top:28px;bottom:auto' : 'top:auto;bottom:24px';
    },
  };
}
