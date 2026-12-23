/**
 * Brings the finished film into public/demo before the site is built on Vercel.
 *
 * The two files are about 130 MB, too heavy to keep in Git, so they are stored
 * with a release and checked against the sums in src/film/files.json. A missing
 * or altered file stops the build, which leaves the last good site in place.
 * Anywhere else this does nothing: the demo page copes without the film.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { from, files } = JSON.parse(await readFile('src/film/files.json', 'utf8'));
const wanted = process.env.VERCEL || process.argv.includes('--now');

if (!wanted) console.log('Leaving the film where it is. Add --now to fetch it.');
else {
  await mkdir('public/demo', { recursive: true });
  await Promise.all(
    Object.entries(files).map(async ([name, sum]) => {
      const path = `public/demo/${name}`;
      const sumOf = (data) => createHash('sha256').update(data).digest('hex');
      const have = await readFile(path).catch(() => null);
      if (have && sumOf(have) === sum) return console.log(`${name} is already here.`);
      for (let attempt = 1; ; attempt++) {
        try {
          const reply = await fetch(`${from}/${name}`, { signal: AbortSignal.timeout(120_000) });
          if (!reply.ok) throw new Error(`the server answered ${reply.status}`);
          const data = Buffer.from(await reply.arrayBuffer());
          if (sumOf(data) !== sum) throw new Error('its contents are not what was published');
          await writeFile(path, data);
          return console.log(`${name}: ${(data.length / 1e6).toFixed(1)} MB`);
        } catch (error) {
          if (attempt === 3) throw new Error(`Could not fetch ${name}: ${error.message}`);
        }
      }
    }),
  );
}
