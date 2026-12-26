import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SIGO_RELEASES_API_URL,
  SIGO_RELEASE_WORKFLOW_URL,
  parseGitHubReleases,
  parseGoVersionFromWorkflow,
} from '../src/app/data/releases-parser.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/releases.generated.ts');
const localWorkflowPath = resolve(projectRoot, '../sigo/.github/workflows/release.yml');

function githubHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sigo-site-sync',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function loadGoVersion() {
  try {
    const res = await fetch(SIGO_RELEASE_WORKFLOW_URL, {
      headers: { 'User-Agent': 'sigo-site-sync' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return parseGoVersionFromWorkflow(await res.text());
  } catch (err) {
    console.warn(
      `Could not fetch ${SIGO_RELEASE_WORKFLOW_URL} (${err.message}); trying local fallback`,
    );
    try {
      return parseGoVersionFromWorkflow(await readFile(localWorkflowPath, 'utf8'));
    } catch {
      return '1.27';
    }
  }
}

async function loadReleases() {
  try {
    const res = await fetch(SIGO_RELEASES_API_URL, { headers: githubHeaders() });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const payload = await res.json();
    return Array.isArray(payload) ? payload : [];
  } catch (err) {
    console.warn(`Could not fetch GitHub releases (${err.message}); writing empty release state`);
    return [];
  }
}

const [goVersion, releases] = await Promise.all([loadGoVersion(), loadReleases()]);
const catalog = parseGitHubReleases(releases, goVersion);

const fileContent = `// Auto-generated from https://github.com/waj334/sigo/releases and release.yml
// Run "npm run sync:releases" to refresh.
import type { ReleasesCatalog } from './releases-parser';

export const GENERATED_RELEASES: ReleasesCatalog = ${JSON.stringify(catalog, null, 2)};
`;

await writeFile(outputPath, fileContent, 'utf8');
console.log(
  `Wrote releases catalog (Go ${catalog.goVersion}, stable=${catalog.latestRelease?.tag ?? 'none'}, nightly=${catalog.latestNightly?.tag ?? 'none'})`,
);
