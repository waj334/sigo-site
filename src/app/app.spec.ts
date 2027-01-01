import { TestBed } from '@angular/core/testing';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { parseBoardsReadme } from './data/boards-parser';
import { DOCS_CATALOG } from './data/docs-catalog';
import { renderDocMarkdown } from './data/docs-markdown';
import { filterExamples } from './data/examples-model';
import { GENERATED_EXAMPLES } from './data/examples.generated';
import { parseGitHubReleases, parseGoVersionFromWorkflow } from './data/releases-parser';
import { ExamplesPage } from './pages/examples/examples';
import { HomePage } from './pages/home/home';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the SiGo hero headline on home route', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('bare-metal silicon');
  });

  it('should render markdown documentation in-app on /docs routes', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/docs/quickstart');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.doc-prose h1')?.textContent).toContain('Getting Started');
    expect(el.querySelectorAll('.docs-nav-item').length).toBe(DOCS_CATALOG.length);
    expect(el.querySelectorAll('.doc-code-block').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.docs-toc-list a').length).toBeGreaterThan(0);
  });

  it('should render the memory-safety documentation page', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/docs/memory-safety');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.doc-prose h1')?.textContent).toContain('Compile-Time Memory Safety');
    expect(el.querySelectorAll('.doc-code-block').length).toBeGreaterThan(0);
  });

  it('should render the c-interop documentation page', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/docs/c-interop');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.doc-prose h1')?.textContent).toContain('Native C Interoperability & CGo');
    expect(el.querySelectorAll('.doc-code-block').length).toBeGreaterThan(0);
  });

  it('should navigate to /examples and deep-link to a specific example', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/examples/raspberrypi/rp2350/amp-mixed');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.examples-title')?.textContent?.trim()).toBe('Examples');
    expect(el.querySelector('.examples-subtitle')).toBeNull();
    expect(el.querySelector('.example-detail-title')?.textContent).toContain('RP2350');
    expect(el.querySelectorAll('.example-file-tab').length).toBeGreaterThan(2);
    expect(el.querySelectorAll('.example-code-line').length).toBeGreaterThan(0);
  });
});

describe('ExamplesPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExamplesPage],
      providers: [
        provideRouter(routes),
        { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
      ],
    }).compileComponents();
  });

  it('filters examples by architecture, topic, and search query and switches file tabs', () => {
    const fixture = TestBed.createComponent(ExamplesPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(GENERATED_EXAMPLES.length).toBeGreaterThan(40);
    expect(el.querySelectorAll('.example-nav-item').length).toBe(GENERATED_EXAMPLES.length);

    // Filter by search query matching Waveshare LCD demo
    const input = el.querySelector('.examples-search-field input') as HTMLInputElement;
    input.value = 'ST7735S';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const items = el.querySelectorAll('.example-nav-item');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('RP2040 LCD 0.96');

    // Switch to target.yaml tab
    const yamlTab = Array.from(el.querySelectorAll('.example-file-tab')).find((t) =>
      t.textContent?.includes('target.yaml'),
    ) as HTMLElement;
    expect(yamlTab).toBeTruthy();
    yamlTab.click();
    fixture.detectChanges();
    expect(el.querySelector('.example-code-path')?.textContent).toBe('target.yaml');

    // Verify pure filter helper across architectures and categories
    const riscv = filterExamples(GENERATED_EXAMPLES, {
      arch: 'riscv',
      category: 'all',
      query: '',
    });
    expect(riscv.length).toBeGreaterThan(0);
    expect(riscv.every((e) => e.archs.includes('riscv'))).toBe(true);
  });
});

describe('HomePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter(routes),
        { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
      ],
    }).compileComponents();
  });

  it('should filter boards by architecture using Material chips', async () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const headingBefore = el.querySelector('.board-explorer-header h3')?.textContent ?? '';
    expect(headingBefore).toContain('32');

    const riscvOption = Array.from(el.querySelectorAll('mat-chip-option')).find(
      (chip) => chip.textContent?.trim() === 'RISC-V',
    ) as HTMLElement;
    const riscvBtn = riscvOption.querySelector('button') ?? riscvOption;
    riscvBtn.click();
    fixture.detectChanges();

    const riscvCards = el.querySelectorAll('.board-card');
    expect(riscvCards.length).toBeGreaterThan(0);
    expect(riscvCards.length).toBeLessThan(32);
  });

  it('should filter boards by search query', () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const input = el.querySelector('.board-search-field input') as HTMLInputElement;
    input.value = 'teensy';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const cards = el.querySelectorAll('.board-card');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Teensy 4.1');
  });

  it('should switch interactive Material code example tabs', async () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const asmTab = Array.from(el.querySelectorAll('.code-window [role="tab"]')).find((tab) =>
      tab.textContent?.includes('Inline ASM'),
    ) as HTMLElement;
    asmTab.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(asmTab.getAttribute('aria-selected')).toBe('true');
    const asmPanelId = asmTab.getAttribute('aria-controls');
    const asmPanel = asmPanelId ? el.querySelector(`#${asmPanelId}`) : null;
    expect(asmPanel?.querySelector('.code-filename')?.textContent).toContain('dsp.go');
    expect(asmPanel?.querySelector('.code-pre')?.textContent).toContain('asm.Reserve');
    expect(asmPanel?.querySelector('.code-pre')?.textContent).toContain('asm.InOut');

    const isrTab = Array.from(el.querySelectorAll('.code-window [role="tab"]')).find((tab) =>
      tab.textContent?.includes('ISR'),
    ) as HTMLElement;
    isrTab.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(isrTab.getAttribute('aria-selected')).toBe('true');
    const panelId = isrTab.getAttribute('aria-controls');
    const panel = panelId ? el.querySelector(`#${panelId}`) : null;
    expect(panel?.querySelector('.code-filename')?.textContent).toContain('irq.go');
    expect(panel?.querySelector('.code-pre')?.textContent).toContain('//sigo:interrupt');
  });

  it('renders the Download section with Latest Release, Latest Nightly, and Go version', () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const downloadSection = el.querySelector('#download');
    expect(downloadSection?.textContent).toContain('Download SiGo');
    expect(downloadSection?.textContent).toContain('Latest Release');
    expect(downloadSection?.textContent).toContain('Latest Nightly');
    expect(downloadSection?.querySelector('.go-version-pill')?.textContent).toContain('Go 1.27');
  });

  it('renders a themed Marketplace install button on the plugin capability tile', () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const pluginCard = Array.from(el.querySelectorAll('.feature-card')).find((card) =>
      card.textContent?.includes('JetBrains GoLand & IntelliJ Plugin'),
    );
    expect(pluginCard).toBeTruthy();
    const btn = pluginCard?.querySelector<HTMLAnchorElement>('.feature-action-btn');
    expect(btn?.getAttribute('href')).toBe('https://plugins.jetbrains.com/plugin/37806-sigo');
    expect(btn?.textContent).toContain('Install from Marketplace');
    expect(pluginCard?.textContent).not.toContain('Coming soon');
  });
});

describe('renderDocMarkdown', () => {
  it('strips manual TOC comments, extracts headings, rewrites internal/repo links, and highlights code', () => {
    const sample = `# Sample Guide

<!-- toc -->
**Contents**
- [Intro](#intro)
<!-- /toc -->

## Intro

See [Flashing](flashing.md#qspi-loader), [Examples](../examples), [Memory Safety](../examples/qemu/mps2an500/memory-safety), [RP2350](../examples/raspberrypi/rp2350/README.md), and [Makefile](../Makefile).

\`\`\`go
package main

//sigo:interrupt
func tick() {}
\`\`\`
`;
    const rendered = renderDocMarkdown(sample);
    expect(rendered.html).not.toContain('Contents');
    expect(rendered.toc).toEqual([{ id: 'intro', text: 'Intro', level: 2 }]);
    expect(rendered.html).toContain('data-doc-slug="flashing"');
    expect(rendered.html).toContain('data-doc-fragment="qspi-loader"');
    expect(rendered.html).toContain('href="/examples" data-app-route="/examples"');
    expect(rendered.html).toContain(
      'href="/examples/qemu/mps2an500/memory-safety" data-app-route="/examples/qemu/mps2an500/memory-safety"',
    );
    expect(rendered.html).toContain(
      'href="/examples/raspberrypi/rp2350" data-app-route="/examples/raspberrypi/rp2350"',
    );
    expect(rendered.html).toContain('https://github.com/waj334/sigo/tree/development/Makefile');
    expect(rendered.html).toContain('tok-kw');
    expect(rendered.html).toContain('tok-dir');
    expect(rendered.codeBlocks).toHaveLength(1);
  });
});

describe('parseBoardsReadme', () => {
  it('parses vendors, multi-arch RP2350, RISC-V, and Xtensa rows from README markdown', () => {
    const sample = `
# SiGo Board Support Packages

## Supported Boards

### Raspberry Pi

| Board | Package | MCU | \`--cpu\` Target | On-Board Features |
| --- | --- | --- | --- | --- |
| Raspberry Pi Pico 2 W | [\`raspberrypi/pico2w\`](raspberrypi/pico2w) | RP2350 | \`rp2350\`, \`rp2350-riscv\` | Dual Cortex-M33 / Hazard3 RISC-V, Wi-Fi |

### Espressif

| Board | Package | MCU | \`--cpu\` Target | On-Board Features |
| --- | --- | --- | --- | --- |
| Espressif ESP32-C3-DevKitM-1 | [\`espressif/esp32c3devkitm1\`](espressif/esp32c3devkitm1) | ESP32-C3 | \`esp32c3\` | 160 MHz RV32IMC RISC-V |

### Inland

| Board | Package | MCU | \`--cpu\` Target | On-Board Features |
| --- | --- | --- | --- | --- |
| Inland ESP32-WROOM | [\`inland/esp32wroom\`](inland/esp32wroom) | ESP32 | \`esp32\` | Dual Xtensa LX6 |

## Board Metadata
`;

    const boards = parseBoardsReadme(sample);
    expect(boards).toHaveLength(3);
    expect(boards[0]).toMatchObject({
      name: 'Raspberry Pi Pico 2 W',
      vendor: 'Raspberry Pi',
      pkg: 'raspberrypi/pico2w',
      url: 'https://github.com/waj334/board/tree/main/raspberrypi/pico2w',
      cpus: ['rp2350', 'rp2350-riscv'],
      archs: ['arm', 'riscv'],
    });
    expect(boards[1].archs).toEqual(['riscv']);
    expect(boards[2].archs).toEqual(['xtensa']);
  });
});

describe('releases parser', () => {
  it('parses Go language version from release workflow', () => {
    expect(parseGoVersionFromWorkflow('env:\n  GO_VERSION: "1.27.4"\n')).toBe('1.27');
  });

  it('splits stable and nightly GitHub releases with platform assets, Go language stamp, and checksums', () => {
    const catalog = parseGitHubReleases(
      [
        {
          tag_name: 'nightly',
          name: 'Nightly Build',
          prerelease: true,
          published_at: '2026-12-25T06:00:00Z',
          html_url: 'https://github.com/waj334/sigo/releases/tag/nightly',
          body: '- **Go Language:** `go1.27` (built with `go1.27.4`)',
          assets: [
            {
              name: 'sigo-nightly-linux-amd64.tar.gz',
              size: 120_000_000,
              browser_download_url: 'https://example.com/sigo-nightly-linux-amd64.tar.gz',
            },
            {
              name: 'sigo-nightly-linux-amd64.tar.gz.sha256',
              size: 96,
              browser_download_url: 'https://example.com/sigo-nightly-linux-amd64.tar.gz.sha256',
            },
          ],
        },
        {
          tag_name: 'v0.1.0',
          name: 'v0.1.0',
          prerelease: false,
          published_at: '2026-12-20T00:00:00Z',
          html_url: 'https://github.com/waj334/sigo/releases/tag/v0.1.0',
          assets: [
            {
              name: 'sigo-v0.1.0-darwin-arm64.tar.gz',
              size: 110_000_000,
              browser_download_url: 'https://example.com/sigo-v0.1.0-darwin-arm64.tar.gz',
            },
          ],
        },
      ],
      '1.27',
    );

    expect(catalog.latestRelease?.tag).toBe('v0.1.0');
    expect(catalog.latestRelease?.goVersion).toBe('1.27');
    expect(catalog.latestRelease?.assets['darwin-arm64']?.name).toBe(
      'sigo-v0.1.0-darwin-arm64.tar.gz',
    );
    expect(catalog.latestNightly?.tag).toBe('nightly');
    expect(catalog.latestNightly?.goVersion).toBe('1.27');
    expect(catalog.latestNightly?.assets['linux-amd64']?.sha256Url).toBe(
      'https://example.com/sigo-nightly-linux-amd64.tar.gz.sha256',
    );
  });

  it('prefers newer asset updated_at over stale published_at for rolling nightly releases', () => {
    const catalog = parseGitHubReleases(
      [
        {
          tag_name: 'nightly',
          name: 'Nightly (2026-12-27 · d2f177c)',
          prerelease: true,
          published_at: '2026-12-26T01:30:02Z',
          created_at: '2026-12-27T08:15:53Z',
          html_url: 'https://github.com/waj334/sigo/releases/tag/nightly',
          assets: [
            {
              name: 'sigo-nightly-linux-amd64.tar.gz',
              size: 120_000_000,
              browser_download_url: 'https://example.com/sigo-nightly-linux-amd64.tar.gz',
              updated_at: '2026-12-27T11:20:22Z',
            },
          ],
        },
      ],
      '1.27',
    );

    expect(catalog.latestNightly?.publishedAt).toBe('2026-12-27T11:20:22Z');
  });
});
