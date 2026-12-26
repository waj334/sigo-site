export interface DocEntryMeta {
  slug: string;
  file: string;
  title: string;
  shortTitle: string;
  icon: string;
  summary: string;
  rawUrl: string;
  githubUrl: string;
}

export const SIGO_DOCS_RAW_BASE =
  'https://raw.githubusercontent.com/waj334/sigo/development/docs';
export const SIGO_DOCS_GITHUB_BASE =
  'https://github.com/waj334/sigo/blob/development/docs';
export const SIGO_REPO_BLOB_BASE =
  'https://github.com/waj334/sigo/blob/development';
export const SIGO_REPO_TREE_BASE =
  'https://github.com/waj334/sigo/tree/development';

function makeDoc(
  slug: string,
  file: string,
  title: string,
  shortTitle: string,
  icon: string,
  summary: string,
): DocEntryMeta {
  return {
    slug,
    file,
    title,
    shortTitle,
    icon,
    summary,
    rawUrl: `${SIGO_DOCS_RAW_BASE}/${file}`,
    githubUrl: `${SIGO_DOCS_GITHUB_BASE}/${file}`,
  };
}

export const DOCS_CATALOG: DocEntryMeta[] = [
  makeDoc(
    'index',
    'index.md',
    'Overview',
    'Overview',
    'menu_book',
    'Guide index, examples, and related SiGo ecosystem repositories.',
  ),
  makeDoc(
    'quickstart',
    'quickstart.md',
    'Getting Started',
    'Getting Started',
    'rocket_launch',
    'Run your first program in QEMU, run sigoc test, and create a board project.',
  ),
  makeDoc(
    'flashing',
    'flashing.md',
    'Device Programming',
    'Device Programming',
    'memory',
    'sigoc flash, target.yaml schema, QSPI flash loaders, and probe backends.',
  ),
  makeDoc(
    'language-and-directives',
    'language-and-directives.md',
    'Language, Directives & Packages',
    'Language & Directives',
    'code',
    'Compiler directives, inline assembly, volatile MMIO, linker scripts, and stdlib.',
  ),
  makeDoc(
    'debugging',
    'debugging.md',
    'Debugging',
    'Debugging',
    'bug_report',
    'One-command GDB sessions on hardware or QEMU and Go type pretty-printers.',
  ),
  makeDoc(
    'ai-agents',
    'ai-agents.md',
    'AI Coding Agents (MCP)',
    'AI Coding Agents',
    'smart_toy',
    'Connect Claude Code, Cursor, Codex, and JetBrains agents via sigoc mcp.',
  ),
];

export const DOC_BY_SLUG: Record<string, DocEntryMeta> = Object.fromEntries(
  DOCS_CATALOG.map((doc) => [doc.slug, doc]),
);

export const DOC_BY_FILE: Record<string, DocEntryMeta> = Object.fromEntries(
  DOCS_CATALOG.map((doc) => [doc.file.toLowerCase(), doc]),
);
