'use client';

import { useEffect, useRef } from 'react';
import type { RunEvent } from '../engine/events';
import { createFilm, type Film } from './film';
import './film.css';

declare global {
  interface Window {
    film?: Film;
  }
}

export function FilmStage({ events }: { events: RunEvent[] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (root.current && !window.film) window.film = createFilm(root.current, events);
  }, [events]);
  return <div className="film" ref={root} />;
}
