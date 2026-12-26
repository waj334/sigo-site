import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS_CATALOG } from '../src/app/data/docs-catalog.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/docs.generated.ts');
const localDocsDir = resolve(projectRoot, '../sigo/docs');

async function loadDoc(doc) {
  const preferLocal = process.env.SIGO_DOCS_LOCAL === '1';
  if (!preferLocal) {
    try {
      const res = await fetch(doc.rawUrl, {
        headers: { 'User-Agent': 'sigo-site-sync' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const text = await res.text();
      console.log(`Fetched ${doc.file} from ${doc.rawUrl}`);
      return text;
    } catch (err) {
      console.warn(
        `Could not fetch ${doc.rawUrl} (${err.message}); trying local fallback ${localDocsDir}/${doc.file}`,
      );
    }
  }
  const localPath = resolve(localDocsDir, doc.file);
  const text = await readFile(localPath, 'utf8');
  console.log(`Loaded ${doc.file} from ${localPath}`);
  return text;
}

const docsBySlug = {};
for (const doc of DOCS_CATALOG) {
  const markdown = await loadDoc(doc);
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
