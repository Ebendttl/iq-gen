'use client';

import { useState } from 'react';

/** Copies the page's address. Where that isn't allowed, it says so and the address bar still works. */
export function CopyLink() {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      setSaid('Link copied');
    } catch {
      setSaid('Couldn’t copy. Use the address bar.');
    }
  };
  return (
    <>
      <button className="button" type="button" onClick={copy}>
        Copy link
      </button>
      <span role="status">{said}</span>
    </>
  );
}
