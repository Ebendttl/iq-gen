export const ROLE_LENGTH = 32;

/** Links can prefill the role (?role=), so treat it as untrusted text. It is never run automatically. */
export function cleanRole(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9 &/+.,'-]/g, '')
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, ROLE_LENGTH);
}
