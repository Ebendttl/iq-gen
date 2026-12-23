import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FilmStage } from '../../src/film/FilmStage';
import { recordings } from '../../src/recordings';

export const metadata: Metadata = { title: 'Film', robots: { index: false } };

/** The set the demo film is shot on. scripts/film.ts drives it frame by frame; it isn't part of the site. */
export default function Film() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <FilmStage events={recordings('preview')[0]!.events} />;
}
