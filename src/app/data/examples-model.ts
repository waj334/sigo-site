import type { ArchId } from './boards-parser';

export type ExampleCategoryId =
  | 'all'
  | 'getting-started'
  | 'concurrency'
  | 'networking'
  | 'peripherals'
  | 'usb'
  | 'display'
  | 'low-level';

export interface ExampleCategoryInfo {
  id: ExampleCategoryId;
  label: string;
  icon: string;
}

export const EXAMPLE_CATEGORIES: ExampleCategoryInfo[] = [
  { id: 'all', label: 'All Topics', icon: 'apps' },
  { id: 'getting-started', label: 'Getting Started', icon: 'rocket_launch' },
  { id: 'concurrency', label: 'Concurrency & Multi-Core', icon: 'hub' },
  { id: 'networking', label: 'Wi-Fi, BLE & IoT', icon: 'wifi' },
  { id: 'peripherals', label: 'Peripherals & Buses', icon: 'memory' },
  { id: 'usb', label: 'USB & Serial', icon: 'usb' },
  { id: 'display', label: 'Displays', icon: 'monitor' },
  { id: 'low-level', label: 'ASM, IRQ & Flash', icon: 'developer_board' },
];

export interface ExampleFile {
  path: string;
  lang: string;
  content: string;
}

export interface ExampleEntry {
  id: string;
  title: string;
  shortName: string;
  vendor: string;
  board: string;
  cpus: string[];
  archs: ArchId[];
  category: Exclude<ExampleCategoryId, 'all'>;
  programmer?: string;
  multicore?: 'amp' | 'smp';
  description: string;
  githubUrl: string;
  rawBaseUrl: string;
  runCommand: string;
  files: ExampleFile[];
}

export const SIGO_EXAMPLES_REPO_URL =
  'https://github.com/waj334/sigo/tree/development/examples';

export function filterExamples(
  examples: ExampleEntry[],
  options: {
    arch: 'all' | ArchId;
    category: ExampleCategoryId;
    query: string;
    includeSource?: boolean;
  },
): ExampleEntry[] {
  const q = options.query.trim().toLowerCase();
  return examples.filter((ex) => {
    if (options.arch !== 'all' && !ex.archs.includes(options.arch)) {
      return false;
    }
    if (options.category !== 'all' && ex.category !== options.category) {
      return false;
    }
    if (!q) {
      return true;
    }
    const metaHaystack =
      `${ex.id} ${ex.title} ${ex.shortName} ${ex.vendor} ${ex.board} ${ex.cpus.join(' ')} ${ex.programmer ?? ''} ${ex.multicore ?? ''} ${ex.description}`.toLowerCase();
    if (metaHaystack.includes(q)) {
      return true;
    }
    if (options.includeSource !== false) {
      return ex.files.some(
        (f) => f.path.toLowerCase().includes(q) || f.content.toLowerCase().includes(q),
      );
    }
    return false;
  });
}
