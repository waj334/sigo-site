import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSitemap } from './write-sitemap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'src/app/data/examples.generated.ts');
const localExamplesDir = resolve(projectRoot, '../sigo/examples');

const REPO = 'waj334/sigo';
const BRANCH = 'development';
const TREE_API_URL = `https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`;
const RAW_BASE_URL = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/examples`;
const GITHUB_TREE_BASE = `https://github.com/${REPO}/tree/${BRANCH}/examples`;

const ALLOWED_EXTENSIONS = new Set(['.go', '.yaml', '.yml', '.md', '.ld', '.pem', '.s', '.S']);
const ALLOWED_FILENAMES = new Set(['Makefile']);
const IGNORED_TOP_FILES = new Set(['go.mod', 'go.sum', 'go.work', 'go.work.sum']);

const VENDOR_LABELS = {
  adafruit: 'Adafruit',
  arduino: 'Arduino',
  espressif: 'Espressif',
  generic: 'Generic',
  inland: 'Inland',
  microchip: 'Microchip',
  nordic: 'Nordic',
  pjrc: 'PJRC',
  qemu: 'QEMU (No Hardware)',
  raspberrypi: 'Raspberry Pi',
  st: 'STMicroelectronics',
  waveshare: 'Waveshare',
  wemos: 'WEMOS',
};

const VENDOR_ORDER = [
  'qemu',
  'raspberrypi',
  'st',
  'arduino',
  'espressif',
  'wemos',
  'inland',
  'pjrc',
  'nordic',
  'microchip',
  'waveshare',
  'adafruit',
  'generic',
];

const TOKEN_LABELS = {
  adc: 'ADC',
  amp: 'AMP',
  arm: 'ARM',
  atsamd21: 'ATSAMD21',
  atsamd2x: 'ATSAMD2x',
  atsame51: 'ATSAME51',
  atsamx51: 'ATSAMx51',
  atsamx5x: 'ATSAMx5x',
  ble: 'BLE',
  can: 'CAN',
  cdc: 'CDC',
  dac: 'DAC',
  dualserial: 'Dual USB Serial',
  esp32c3: 'ESP32-C3',
  esp32wroom: 'ESP32-WROOM',
  fpu: 'FPU',
  giga: 'GIGA',
  haltest: 'HAL Test',
  https: 'HTTPS / TLS',
  i2c: 'I2C',
  ipc: 'IPC',
  lcd: 'LCD',
  m0: 'M0',
  mps2an500: 'MPS2-AN500',
  mps2an521: 'MPS2-AN521',
  mqtt: 'MQTT',
  nanoesp32: 'Nano ESP32',
  nrf52840: 'nRF52840',
  qspi: 'QSPI',
  r1: 'R1',
  riscv: 'RISC-V',
  rp2040: 'RP2040',
  rp2350: 'RP2350',
  rtc: 'RTC',
  s2mini: 'S2 Mini',
  sdio: 'SDIO',
  smp: 'SMP',
  smpsoak: 'SMP Soak Test',
  spi: 'SPI',
  stm32h7: 'STM32H7',
  stm32h747: 'STM32H747',
  stm32h750: 'STM32H750',
  tcp: 'TCP',
  teensy41: 'Teensy 4.1',
  uart: 'UART',
  usb: 'USB',
  wifi: 'Wi-Fi',
  xiaosense: 'XIAO Sense',
  xip: 'XIP',
};

function formatSegment(segment) {
  const lower = segment.toLowerCase();
  if (TOKEN_LABELS[lower]) {
    return TOKEN_LABELS[lower];
  }
  return segment
    .split(/[-_]/)
    .map((part) => {
      const p = part.toLowerCase();
      if (TOKEN_LABELS[p]) {
        return TOKEN_LABELS[p];
      }
      if (/^\d/.test(part)) {
        return part;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function detectFileLang(filePath) {
  const base = posix.basename(filePath);
  if (base === 'Makefile') return 'sh';
  const ext = posix.extname(base).toLowerCase();
  if (ext === '.go') return 'go';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  if (ext === '.md') return 'md';
  if (ext === '.ld') return 'ld';
  if (ext === '.s') return 'asm';
  return 'text';
}

function isIncludedFile(relPath) {
  const parts = relPath.split('/');
  if (parts.some((p) => p === 'build' || p.startsWith('.'))) {
    return false;
  }
  if (parts.length === 1 && IGNORED_TOP_FILES.has(parts[0])) {
    return false;
  }
  const base = parts[parts.length - 1];
  if (ALLOWED_FILENAMES.has(base)) {
    return true;
  }
  const ext = posix.extname(base);
  return ALLOWED_EXTENSIONS.has(ext);
}

function parseTargetYaml(yamlText) {
  const cpus = [];
  let programmer;
  let hasCores = false;
  const tags = [];

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '');
    const cpuMatch = line.match(/^\s*(?:-\s*)?cpu\s*:\s*["']?([A-Za-z0-9._-]+)["']?/);
    if (cpuMatch && !cpus.includes(cpuMatch[1])) {
      cpus.push(cpuMatch[1]);
    }
    const progMatch = line.match(/^\s*programmer\s*:\s*["']?([A-Za-z0-9._-]+)["']?/);
    if (progMatch && !programmer) {
      programmer = progMatch[1];
    }
    if (/^\s*cores\s*:/.test(line)) {
      hasCores = true;
    }
    const inlineTags = line.match(/^\s*tags\s*:\s*\[([^\]]+)\]/);
    if (inlineTags) {
      for (const t of inlineTags[1].split(',')) {
        const cleaned = t.trim().replace(/^["']|["']$/g, '');
        if (cleaned) tags.push(cleaned);
      }
    }
  }

  return { cpus, programmer, hasCores, tags };
}

function inferArchs(id, cpus) {
  const archs = new Set();
  for (const cpu of cpus) {
    const c = cpu.toLowerCase();
    if (c.includes('riscv') || c.includes('esp32c') || c.includes('rv32')) {
      archs.add('riscv');
    } else if (c.startsWith('esp32')) {
      archs.add('xtensa');
    } else {
      archs.add('arm');
    }
  }
  if (archs.size === 0) {
    const lower = id.toLowerCase();
    if (lower.includes('riscv') || lower.includes('esp32c3')) {
      archs.add('riscv');
    } else if (lower.includes('esp32') || lower.includes('s2mini')) {
      archs.add('xtensa');
    } else {
      archs.add('arm');
    }
  }
  return Array.from(archs);
}

function inferCategory(id, multicore, files) {
  const lower = id.toLowerCase();
  const mainContent = files
    .filter((f) => f.lang === 'go')
    .map((f) => f.content)
    .join('\n')
    .toLowerCase();

  if (lower.includes('lcd') || lower.includes('display')) return 'display';
  if (
    lower.includes('wifi') ||
    lower.includes('bluetooth') ||
    lower.includes('wireless') ||
    lower.includes('https') ||
    lower.includes('mqtt')
  ) {
    return 'networking';
  }
  if (multicore || lower.includes('goroutine') || lower.includes('smp') || lower.includes('amp')) {
    return 'concurrency';
  }
  if (
    lower.includes('assembly') ||
    lower.includes('interrupt') ||
    lower.includes('qspi-xip') ||
    lower.includes('fpu')
  ) {
    return 'low-level';
  }
  if (lower.includes('usb') || lower.includes('serial') || lower.includes('uart')) {
    return 'usb';
  }
  if (
    lower.includes('adc') ||
    lower.includes('dac') ||
    lower.includes('i2c') ||
    lower.includes('spi') ||
    lower.includes('can') ||
    lower.includes('rtc') ||
    lower.includes('sdio') ||
    lower.includes('timer') ||
    lower.includes('haltest')
  ) {
    return 'peripherals';
  }
  if (lower.includes('blinky') || lower.includes('hello')) {
    return 'getting-started';
  }
  if (mainContent.includes('asm.inline')) return 'low-level';
  return 'getting-started';
}

function extractLeadingGoComment(goSource) {
  const lines = goSource.split(/\r?\n/);
  const block = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (trimmed === '') {
      if (block.length > 0) break;
      continue;
    }
    if (trimmed.startsWith('//go:') || trimmed.startsWith('//sigo:') || trimmed.startsWith('// +build')) {
      continue;
    }
    if (trimmed.startsWith('//')) {
      const text = trimmed.replace(/^\/\/\s?/, '').trim();
      if (text) block.push(text);
      continue;
    }
    break;
  }
  if (block.length === 0) return '';
  const joined = block.join(' ').replace(/\s+/g, ' ').trim();
  return joined.length > 260 ? `${joined.slice(0, 257).trimEnd()}...` : joined;
}

function synthesizeDescription(vendorLabel, boardLabel, shortName, cpus, multicore, programmer) {
  const cleanVendor = vendorLabel.replace(/\s*\([^)]*\)$/, '');
  const cpuList = cpus.length > 0 ? cpus.join(' + ') : boardLabel;
  if (multicore === 'amp') {
    return `Heterogeneous multi-core AMP example on ${boardLabel} (${cpuList}) with cross-core IPC.`;
  }
  if (multicore === 'smp') {
    return `Symmetric multi-core (SMP) goroutine example targeting ${boardLabel} (${cpuList}).`;
  }
  if (programmer === 'qemu') {
    return `${shortName} firmware example running on emulated ${boardLabel} (${cpuList}) in QEMU with no hardware required.`;
  }
  return `${shortName} firmware example for ${cleanVendor} ${boardLabel} targeting ${cpuList}.`;
}

function sortExampleFiles(files) {
  const weight = (p) => {
    if (p === 'main.go') return 0;
    if (p === 'target.yaml') return 1;
    if (p.endsWith('/main.go')) return 2;
    if (p.endsWith('.go')) return 3;
    if (p.endsWith('.yaml') || p.endsWith('.yml')) return 4;
    if (p === 'README.md' || p.endsWith('.md')) return 5;
    return 6;
  };
  return [...files].sort((a, b) => weight(a.path) - weight(b.path) || a.path.localeCompare(b.path));
}

function buildExamplesFromFileMap(fileMap) {
  // Every directory containing target.yaml is an example root.
  const exampleDirs = new Set();
  for (const relPath of fileMap.keys()) {
    if (posix.basename(relPath) === 'target.yaml') {
      exampleDirs.add(posix.dirname(relPath));
    }
  }

  const sortedRoots = Array.from(exampleDirs).sort();
  const examples = [];

  for (const rootDir of sortedRoots) {
    const prefix = `${rootDir}/`;
    const files = [];
    for (const [relPath, content] of fileMap.entries()) {
      if (!relPath.startsWith(prefix)) continue;
      // Don't swallow nested example roots (none exist currently, but guard anyway).
      const subPath = relPath.slice(prefix.length);
      const nestedRoot = sortedRoots.find(
        (other) => other !== rootDir && other.startsWith(prefix) && relPath.startsWith(`${other}/`),
      );
      if (nestedRoot) continue;
      files.push({
        path: subPath,
        lang: detectFileLang(subPath),
        content: content.replace(/\r\n/g, '\n').trimEnd(),
      });
    }

    const sortedFiles = sortExampleFiles(files);
    const targetFile = sortedFiles.find((f) => f.path === 'target.yaml');
    const parsedTarget = targetFile ? parseTargetYaml(targetFile.content) : { cpus: [], programmer: undefined, hasCores: false, tags: [] };

    const segments = rootDir.split('/');
    const vendorKey = segments[0];
    const vendor = VENDOR_LABELS[vendorKey] ?? formatSegment(vendorKey);

    let board;
    let shortName;
    if (segments.length === 2) {
      board = formatSegment(segments[1]);
      shortName = formatSegment(segments[1]);
    } else {
      const boardSegs = segments.slice(1, -1);
      // Avoid redundant family+chip like `stm32h7 / stm32h747` or `atsamd2x / atsamd21`
      const compactBoard =
        boardSegs.length >= 2 &&
        boardSegs[boardSegs.length - 1].toLowerCase().startsWith(boardSegs[0].toLowerCase().slice(0, 6))
          ? [boardSegs[boardSegs.length - 1]]
          : boardSegs;
      board = compactBoard.map(formatSegment).join(' ');
      shortName = formatSegment(segments[segments.length - 1]);
    }

    const title = board === shortName ? `${vendor} ${board}` : `${board} · ${shortName}`;
    const archs = inferArchs(rootDir, parsedTarget.cpus);
    const lowerId = rootDir.toLowerCase();
    let multicore;
    if (parsedTarget.hasCores || lowerId.includes('amp')) {
      multicore = 'amp';
    } else if (lowerId.includes('smp')) {
      multicore = 'smp';
    }

    const category = inferCategory(rootDir, multicore, sortedFiles);
    const mainGo = sortedFiles.find((f) => f.path === 'main.go') ?? sortedFiles.find((f) => f.path.endsWith('/main.go'));
    const extractedDesc = mainGo ? extractLeadingGoComment(mainGo.content) : '';
    const description =
      extractedDesc ||
      synthesizeDescription(vendor, board, shortName, parsedTarget.cpus, multicore, parsedTarget.programmer);

    const runCommand =
      parsedTarget.programmer === 'qemu'
        ? `sigoc flash ./examples/${rootDir}`
        : `sigoc build ./examples/${rootDir}`;

    const entry = {
      id: rootDir,
      title,
      shortName,
      vendor,
      board,
      cpus: parsedTarget.cpus,
      archs,
      category,
      ...(parsedTarget.programmer ? { programmer: parsedTarget.programmer } : {}),
      ...(multicore ? { multicore } : {}),
      description,
      githubUrl: `${GITHUB_TREE_BASE}/${rootDir}`,
      rawBaseUrl: `${RAW_BASE_URL}/${rootDir}`,
      runCommand,
      files: sortedFiles,
    };
    examples.push(entry);
  }

  examples.sort((a, b) => {
    const va = VENDOR_ORDER.indexOf(a.id.split('/')[0]);
    const vb = VENDOR_ORDER.indexOf(b.id.split('/')[0]);
    const ra = va === -1 ? 999 : va;
    const rb = vb === -1 ? 999 : vb;
    if (ra !== rb) return ra - rb;
    return a.id.localeCompare(b.id);
  });

  return examples;
}

async function fetchJson(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sigo-site-sync',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function fetchTextWithRetry(url, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'sigo-site-sync' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 800 * i));
      }
    }
  }
  throw lastErr;
}

async function loadFromGitHub() {
  const tree = await fetchJson(TREE_API_URL);
  if (!Array.isArray(tree.tree)) {
    throw new Error('Unexpected GitHub tree response');
  }
  const paths = tree.tree
    .filter((item) => item.type === 'blob' && item.path.startsWith('examples/'))
    .map((item) => item.path.slice('examples/'.length))
    .filter(isIncludedFile);

  const fileMap = new Map();
  const concurrency = 12;
  let index = 0;

  async function worker() {
    while (index < paths.length) {
      const relPath = paths[index++];
      const content = await fetchTextWithRetry(`${RAW_BASE_URL}/${relPath}`);
      fileMap.set(relPath, content);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(`Fetched ${fileMap.size} example files from GitHub (${REPO}@${BRANCH})`);
  return fileMap;
}

async function walkLocal(dir, rootDir, out) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    const rel = relative(rootDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (entry.name === 'build' || entry.name.startsWith('.')) continue;
      await walkLocal(full, rootDir, out);
    } else if (entry.isFile() && isIncludedFile(rel)) {
      out.set(rel, await readFile(full, 'utf8'));
    }
  }
}

async function loadFromLocal() {
  const fileMap = new Map();
  await walkLocal(localExamplesDir, localExamplesDir, fileMap);
  console.log(`Loaded ${fileMap.size} example files from ${localExamplesDir}`);
  return fileMap;
}

let fileMap = null;
const preferLocal = process.env.SIGO_EXAMPLES_LOCAL === '1';

if (!preferLocal) {
  try {
    fileMap = await loadFromGitHub();
  } catch (err) {
    console.warn(`Could not fetch examples from GitHub (${err.message}); trying local fallback.`);
  }
}

if (!fileMap) {
  try {
    fileMap = await loadFromLocal();
  } catch (err) {
    await access(outputPath);
    console.warn(
      `Could not load local examples (${err.message}); keeping existing src/app/data/examples.generated.ts snapshot.`,
    );
    process.exit(0);
  }
}

const examples = buildExamplesFromFileMap(fileMap);
if (examples.length === 0) {
  throw new Error('No examples discovered; aborting sync.');
}

const fileContent = `// Auto-generated from https://github.com/waj334/sigo/tree/development/examples
// Run "npm run sync:examples" to refresh.
import type { ExampleEntry } from './examples-model';

export const GENERATED_EXAMPLES: ExampleEntry[] = ${JSON.stringify(examples, null, 2)};
`;

await writeFile(outputPath, fileContent, 'utf8');
console.log(`Wrote ${examples.length} examples to src/app/data/examples.generated.ts`);
await writeSitemap(examples.map((e) => e.id));
