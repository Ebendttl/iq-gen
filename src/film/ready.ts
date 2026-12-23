import { existsSync } from 'node:fs';
import { LENGTH } from './plan';

/** Looked up while building. Pages that offer the film say so only once it is there. */
export const filmed = existsSync('public/demo/iq-gen-1080p.mp4');
export const filmNote = (): string | null => (filmed ? `The whole idea in ${Math.round(LENGTH)} seconds, in 4K.` : null);
