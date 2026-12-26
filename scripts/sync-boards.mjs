import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARDS_README_URL, parseBoardsReadme } from '../src/app/data/boards-parser.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/boards.generated.ts');
const localFallbackPath = resolve(projectRoot, '../board/README.md');

async function loadReadme() {
  const url = process.env.SIGO_BOARDS_README_URL || BOARDS_README_URL;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'sigo-site-sync' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const text = await res.text();
    console.log(`Fetched board catalog from ${url}`);
    return text;
  } catch (err) {
    console.warn(`Could not fetch ${url} (${err.message}); trying local fallback ${localFallbackPath}`);
    return await readFile(localFallbackPath, 'utf8');
  }
}

const markdown = await loadReadme();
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
