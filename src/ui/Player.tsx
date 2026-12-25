'use client';

import { useEffect, useRef, useState } from 'react';
import { CHAPTERS, chapterAt, clock } from '../film/plan';
import styles from '../../app/demo/demo.module.css';

const FILES = { '4K': '/demo/iq-gen-4k.mp4', '1080p': '/demo/iq-gen-1080p.mp4' } as const;
type Quality = keyof typeof FILES;
/** 4K only where there are enough pixels to see it. Everyone else can still ask for it. */
const SHARP = '(min-width: 1300px) and (min-resolution: 1.6dppx), (min-width: 2100px)';

/** What each chapter shows, for anyone reading instead of watching. */
const SAYS = [
  'Anyone can sound good in an interview.',
  'Type it, or fill in the bubbles like an exam form.',
  'Two are weak on purpose. A fair test has to throw them out.',
  'The marker never sees who did the work and who is bluffing.',
  'A good question’s line climbs from bluffers to people who did the work. The rest are struck out.',
  'Every question stood up in 3D, to turn and compare.',
  'Four inks, a dark view, and a layout made for phones first.',
  'The questions that survive the run.',
] as const;

const sizeOf = (v: HTMLVideoElement): Quality => (v.videoWidth > 2000 ? '4K' : '1080p');

export function Player() {
  const video = useRef<HTMLVideoElement>(null);
  const [chapter, setChapter] = useState(0);
  const [started, setStarted] = useState(false);
  /** Our own Play button only works once React is here. Until then the browser's controls stand in. */
  const [ready, setReady] = useState(false);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [failed, setFailed] = useState(false);

  // The film may have loaded, or even started, before React was listening.
  useEffect(() => {
    setReady(true);
    if (video.current?.readyState) setQuality(sizeOf(video.current));
    if (video.current && !video.current.paused) setStarted(true);
  }, []);

  const play = () => {
    // A browser may refuse to start with sound; its own controls are still there.
    video.current?.play().catch(() => {});
  };
  const jump = (seconds: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = seconds;
    play();
  };
  const choose = (next: Quality) => {
    const v = video.current;
    if (!v || next === quality) return;
    const at = v.currentTime;
    const running = !v.paused;
    setQuality(next);
    setFailed(false);
    v.src = FILES[next];
    v.addEventListener(
      'loadedmetadata',
      () => {
        v.currentTime = at;
        if (running) play();
      },
      { once: true },
    );
    v.load();
  };

  return (
    <div className={styles.player}>
      <div className={styles.screen}>
        <video
          ref={video}
          className={styles.video}
          controls={started || !ready}
          playsInline
          preload="metadata"
          poster="/demo/poster.jpg"
          aria-label="IQ Gen, a one-minute film with music and no speech"
          onPlay={() => setStarted(true)}
          onTimeUpdate={(e) => setChapter(Math.max(0, chapterAt(e.currentTarget.currentTime)))}
          onLoadedMetadata={(e) => setQuality(sizeOf(e.currentTarget))}
          onError={() => setFailed(true)}
        >
          <source src={FILES['4K']} type="video/mp4" media={SHARP} />
          <source src={FILES['1080p']} type="video/mp4" onError={() => setFailed(true)} />
        </video>
        {ready && !started && !failed && (
          <button className={styles.play} type="button" onClick={play}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4.5v15l13-7.5z" />
            </svg>
            Play
          </button>
        )}
        {failed && (
          <p className={styles.failed} role="status">
            The video didn’t load. Reload the page to try again.
          </p>
        )}
      </div>
      <div className={styles.side}>
        <h2 className={styles.heading}>Chapters</h2>
        <ol className={styles.chapters}>
          {CHAPTERS.map((c, i) => (
            <li key={c.from}>
              <button type="button" className={styles.chapter} aria-current={started && i === chapter ? 'true' : undefined} onClick={() => jump(c.from)}>
                <span className={styles.time}>{clock(c.from)}</span>
                <span>
                  <b>{c.name}</b>
                  <small>{SAYS[i]}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className={styles.quality} role="group" aria-label="Picture quality">
          {(Object.keys(FILES) as Quality[]).map((q) => (
            <button key={q} type="button" aria-pressed={q === quality} onClick={() => choose(q)}>
              {q}
            </button>
          ))}
          <span>60 frames a second, with sound</span>
        </div>
      </div>
    </div>
  );
}
