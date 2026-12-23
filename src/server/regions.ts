import { ACTIVE_PRESET, type PresetName } from '../engine/config';

/**
 * The Gemini API terms (effective 2026-03-23) allow only paid services when an
 * app is offered to users in the EEA, Switzerland or the UK. On a free key,
 * visitors there get recorded runs only, which make no API calls.
 * https://ai.google.dev/gemini-api/terms
 */
const PAID_ONLY = new Set([
  // EU
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // Parts of the EU with their own country codes
  'AX', 'GF', 'GP', 'MF', 'MQ', 'RE', 'YT',
  // Rest of the EEA, then Switzerland and the UK
  'IS', 'LI', 'NO', 'CH', 'GB',
]);

/** `country` is Vercel's x-vercel-ip-country header. An unknown country counts as not allowed. */
export function liveAllowed(country: string | null | undefined, preset: PresetName = ACTIVE_PRESET): boolean {
  if (preset !== 'free') return true;
  const code = country?.trim().toUpperCase() ?? '';
  return /^[A-Z]{2}$/.test(code) && code !== 'XX' && !PAID_ONLY.has(code);
}
