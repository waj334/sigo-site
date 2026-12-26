import { access, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARDS_README_URL, parseBoardsReadme } from '../src/app/data/boards-parser.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/boards.generated.ts');
const localFallbackPath = resolve(projectRoot, '../board/README.md');

async function fetchWithRetry(url, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'sigo-site-sync' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 1000 * i));
      }
    }
  }
  throw lastErr;
}

async function loadReadme() {
  const url = process.env.SIGO_BOARDS_README_URL || BOARDS_README_URL;
  try {
    const text = await fetchWithRetry(url);
    console.log(`Fetched board catalog from ${url}`);
    return text;
  } catch (err) {
    console.warn(`Could not fetch ${url} (${err.message}); trying local fallback ${localFallbackPath}`);
    try {
      return await readFile(localFallbackPath, 'utf8');
    } catch {
      return null;
    }
  }
}

const markdown = await loadReadme();
if (markdown === null) {
  await access(outputPath);
  console.warn('Keeping existing src/app/data/boards.generated.ts snapshot.');
  process.exit(0);
}

const boards = parseBoardsReadme(markdown);
if (boards.length === 0) {
  throw new Error('Parsed 0 boards from waj334/board README.md; aborting sync.');
}

const fileContent = `// Auto-generated from https://github.com/waj334/board/blob/main/README.md
// Run "npm run sync:boards" to refresh.
import type { BoardEntry } from './boards-parser';

export const GENERATED_BOARDS: BoardEntry[] = ${JSON.stringify(boards, null, 2)};
`;

await writeFile(outputPath, fileContent, 'utf8');
console.log(`Wrote ${boards.length} boards to src/app/data/boards.generated.ts`);
