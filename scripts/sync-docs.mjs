import { access, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS_CATALOG } from '../src/app/data/docs-catalog.ts';
import { writeSitemap } from './write-sitemap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/docs.generated.ts');
const localDocsDir = resolve(projectRoot, '../sigo/docs');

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

async function loadDoc(doc) {
  const preferLocal = process.env.SIGO_DOCS_LOCAL === '1';
  if (!preferLocal) {
    try {
      const text = await fetchWithRetry(doc.rawUrl);
      console.log(`Fetched ${doc.file} from ${doc.rawUrl}`);
      return text;
    } catch (err) {
      console.warn(
        `Could not fetch ${doc.rawUrl} (${err.message}); trying local fallback ${localDocsDir}/${doc.file}`,
      );
    }
  }
  try {
    const localPath = resolve(localDocsDir, doc.file);
    const text = await readFile(localPath, 'utf8');
    console.log(`Loaded ${doc.file} from ${localPath}`);
    return text;
  } catch {
    return null;
  }
}

await writeSitemap();

const docsBySlug = {};
for (const doc of DOCS_CATALOG) {
  const markdown = await loadDoc(doc);
  if (markdown === null) {
    await access(outputPath);
    console.warn(`Could not load ${doc.file}; keeping existing src/app/data/docs.generated.ts snapshot.`);
    process.exit(0);
  }
  if (!markdown.trim()) {
    throw new Error(`Loaded empty markdown for ${doc.file}; aborting sync.`);
  }
  docsBySlug[doc.slug] = markdown;
}

const fileContent = `// Auto-generated from https://github.com/waj334/sigo/tree/development/docs
// Run "npm run sync:docs" to refresh.
export const GENERATED_DOCS: Record<string, string> = ${JSON.stringify(docsBySlug, null, 2)};
`;

await writeFile(outputPath, fileContent, 'utf8');
console.log(`Wrote ${Object.keys(docsBySlug).length} docs to src/app/data/docs.generated.ts`);
