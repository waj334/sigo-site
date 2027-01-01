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
    'SiGo documentation index covering getting started, device flashing, compiler directives, debugging, AI coding agents, examples, and ecosystem packages.',
  ),
  makeDoc(
    'quickstart',
    'quickstart.md',
    'Getting Started',
    'Getting Started',
    'rocket_launch',
    'Install SiGo, run bare-metal Go firmware in QEMU with zero hardware, execute standard Go unit tests via sigoc test, and create a board project.',
  ),
  makeDoc(
    'flashing',
    'flashing.md',
    'Device Programming',
    'Device Programming',
    'memory',
    'Flash ARM Cortex-M, RISC-V, and Xtensa microcontrollers with sigoc flash using J-Link, probe-rs, OpenOCD, UF2, DFU, target.yaml, and QSPI flash loaders.',
  ),
  makeDoc(
    'language-and-directives',
    'language-and-directives.md',
    'Language, Directives & Packages',
    'Language & Directives',
    'code',
    'Reference for SiGo compiler directives, type-checked inline assembly, volatile MMIO, interrupt handlers, stack sizing, linker scripts, and stdlib support.',
  ),
  makeDoc(
    'c-interop',
    'c-interop.md',
    'Native C Interoperability & CGo',
    'C Interop & CGo',
    'integration_instructions',
    'Clang-backed import "C/..." header imports and unified import "C" CGo, exact struct/union/bitfield layouts, LLVM bitcode inlining, variadics, //export, --safety=strict noescape borrows, modules.C, and sigoc lsp.',
  ),
  makeDoc(
    'memory-management',
    'memory-management.md',
    'Manual Memory Management',
    'Memory Management',
    'storage',
    'Deterministic zero-GC-pause firmware with scoped bump arenas (arena), ownership-typed manual memory (mem.Box, Slice, Chan, Map), --gc=none, and -tags memcheck.',
  ),
  makeDoc(
    'memory-safety',
    'memory-safety.md',
    'Compile-Time Memory Safety',
    'Memory Safety',
    'verified_user',
    'Compile-time ownership and borrow checking (--safety=check|strict), mem.Ref/Mut borrows, //sigo:affine and //sigo:drop RAII, receiver mutability, lifetimes, and the zero-GC safe/* stdlib.',
  ),
  makeDoc(
    'debugging',
    'debugging.md',
    'Debugging',
    'Debugging',
    'bug_report',
    'Debug bare-metal Go firmware on hardware or QEMU with sigoc gdb, goroutine-aware stack inspection, and Go type pretty-printers.',
  ),
  makeDoc(
    'ai-agents',
    'ai-agents.md',
    'AI Coding Agents (MCP)',
    'AI Coding Agents',
    'smart_toy',
    'Connect Claude Code, Cursor, Codex, and JetBrains AI agents directly to SiGo builds, flashing, tests, serial consoles, and hardware debugging via sigoc mcp.',
  ),
];

export const DOC_BY_SLUG: Record<string, DocEntryMeta> = Object.fromEntries(
  DOCS_CATALOG.map((doc) => [doc.slug, doc]),
);

export const DOC_BY_FILE: Record<string, DocEntryMeta> = Object.fromEntries(
  DOCS_CATALOG.map((doc) => [doc.file.toLowerCase(), doc]),
);
