import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS_CATALOG } from '../src/app/data/docs-catalog.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const sitemapPath = resolve(projectRoot, 'public/sitemap.xml');
const examplesPath = resolve(projectRoot, 'src/app/data/examples.generated.ts');
const SITE_ORIGIN = 'https://si-go.dev';

async function loadExampleIdsFromSnapshot() {
  try {
    const src = await readFile(examplesPath, 'utf8');
    const ids = [];
    for (const match of src.matchAll(/"id":\s*"([^"]+)"/g)) {
      ids.push(match[1]);
    }
    return ids;
  } catch {
    return [];
  }
}

export async function writeSitemap(exampleIds = null) {
  const ids = exampleIds ?? (await loadExampleIdsFromSnapshot());
  const lastmod = new Date().toISOString().slice(0, 10);

  const urls = [
    { loc: `${SITE_ORIGIN}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${SITE_ORIGIN}/examples`, changefreq: 'weekly', priority: '0.9' },
    ...DOCS_CATALOG.map((doc) => ({
      loc: `${SITE_ORIGIN}/docs/${doc.slug}`,
      changefreq: 'weekly',
      priority: doc.slug === 'index' || doc.slug === 'quickstart' ? '0.9' : '0.8',
    })),
    ...ids.map((id) => ({
      loc: `${SITE_ORIGIN}/examples/${id}`,
      changefreq: 'monthly',
      priority: '0.6',
    })),
  ];

  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;

  await writeFile(sitemapPath, xml, 'utf8');
  console.log(`Wrote sitemap (${urls.length} URLs) to public/sitemap.xml`);
}
