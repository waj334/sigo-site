export type ArchId = 'arm' | 'riscv' | 'xtensa';
export type ArchFilter = 'all' | ArchId;

export interface BoardEntry {
  name: string;
  vendor: string;
  pkg: string;
  url: string;
  mcu: string;
  cpus: string[];
  archs: ArchId[];
  features: string;
}

export const BOARDS_REPO_URL = 'https://github.com/waj334/board';
export const BOARDS_README_URL =
  'https://raw.githubusercontent.com/waj334/board/main/README.md';

function stripMarkdown(cell: string): string {
  return cell
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferArchs(cpus: string[], mcu: string, features: string): ArchId[] {
  const found = new Set<ArchId>();

  for (const rawCpu of cpus) {
    const cpu = rawCpu.toLowerCase();
    if (
      cpu.includes('riscv') ||
      cpu.startsWith('rv32') ||
      cpu.startsWith('rv64') ||
      /^esp32c\d/.test(cpu) ||
      /^esp32h\d/.test(cpu) ||
      /^esp32p\d/.test(cpu)
    ) {
      found.add('riscv');
    } else if (cpu === 'esp32' || cpu.startsWith('esp32s')) {
      found.add('xtensa');
    } else if (cpu.length > 0) {
      found.add('arm');
    }
  }

  if (found.size === 0) {
    const text = `${mcu} ${features}`.toLowerCase();
    if (text.includes('xtensa')) {
      found.add('xtensa');
    }
    if (text.includes('risc-v') || text.includes('rv32') || text.includes('hazard3')) {
      found.add('riscv');
    }
    if (text.includes('cortex') || text.includes('arm')) {
      found.add('arm');
    }
  }

  const order: ArchId[] = ['arm', 'riscv', 'xtensa'];
  return order.filter((arch) => found.has(arch));
}

function splitMarkdownRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Parses the "Supported Boards" markdown tables from waj334/board README.md.
 */
export function parseBoardsReadme(markdown: string): BoardEntry[] {
  const lines = markdown.split(/\r?\n/);
  const boards: BoardEntry[] = [];

  let inSupportedSection = false;
  let currentVendor = '';

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^##\s+Supported Boards\b/i.test(trimmed)) {
      inSupportedSection = true;
      continue;
    }

    if (inSupportedSection && /^##\s+/.test(trimmed)) {
      break;
    }

    if (!inSupportedSection) {
      continue;
    }

    const vendorMatch = /^###\s+(.+)$/.exec(trimmed);
    if (vendorMatch) {
      currentVendor = stripMarkdown(vendorMatch[1]);
      continue;
    }

    if (!trimmed.startsWith('|')) {
      continue;
    }

    const cells = splitMarkdownRow(trimmed);
    if (cells.length < 5) {
      continue;
    }

    // Skip table header and separator rows
    if (
      cells[0].toLowerCase() === 'board' ||
      cells.every((cell) => /^:?-+:?$/.test(cell))
    ) {
      continue;
    }

    const name = stripMarkdown(cells[0]);
    const pkgMatch = /\[`?([^`\]]+)`?\]\(([^)]+)\)/.exec(cells[1]);
    const pkg = pkgMatch ? pkgMatch[1].trim() : stripMarkdown(cells[1]);
    const pkgPath = pkgMatch ? pkgMatch[2].trim().replace(/^\.?\//, '') : pkg;
    const mcu = stripMarkdown(cells[2]);
    const cpus = stripMarkdown(cells[3])
      .split(',')
      .map((cpu) => cpu.trim())
      .filter((cpu) => cpu.length > 0);
    const features = stripMarkdown(cells[4]);

    if (!name || !pkg) {
      continue;
    }

    boards.push({
      name,
      vendor: currentVendor || pkg.split('/')[0] || 'Other',
      pkg,
      url: `${BOARDS_REPO_URL}/tree/main/${pkgPath}`,
      mcu,
      cpus,
      archs: inferArchs(cpus, mcu, features),
      features,
    });
  }

  return boards;
}
