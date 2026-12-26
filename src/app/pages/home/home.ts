import {
  AfterViewInit,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HOME_SEO, SeoService } from '../../data/seo';
import {
  ARCH_FAMILIES,
  ArchFilter,
  BOARDS_README_URL,
  BOARDS_REPO_URL,
  BoardEntry,
  CODE_EXAMPLES,
  FEATURES,
  GENERATED_BOARDS,
  GENERATED_RELEASES,
  GOIR_COMPARISON,
  HOST_PLATFORMS,
  HostPlatformId,
  PIPELINE_STAGES,
  REPOSITORIES,
  ReleaseAssetInfo,
  ReleasesCatalog,
  SIGO_RELEASES_API_URL,
  SIGO_RELEASES_PAGE_URL,
  SIGO_RELEASE_WORKFLOW_URL,
  WORKFLOW_TABS,
  detectHostPlatform,
  formatBytes,
  parseBoardsReadme,
  parseGitHubReleases,
  parseGoVersionFromWorkflow,
} from '../../data/sigo-content';

export interface CodeToken {
  text: string;
  kind: 'plain' | 'kw' | 'str' | 'cmt' | 'dir' | 'num' | 'type';
}

const GO_KEYWORDS = new Set([
  'package',
  'import',
  'func',
  'var',
  'const',
  'type',
  'go',
  'for',
  'if',
  'else',
  'return',
  'chan',
  'make',
  'select',
  'defer',
  'range',
]);

const GO_TYPES = new Set([
  'string',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
  'float32',
  'float64',
  'bool',
  'byte',
  'error',
]);

function tokenizeGoCode(code: string): CodeToken[][] {
  let inRawString = false;
  return code.split('\n').map((line) => {
    const tokens: CodeToken[] = [];
    let pos = 0;

    while (pos < line.length) {
      if (inRawString) {
        const end = line.indexOf('`', pos);
        if (end === -1) {
          tokens.push({ text: line.slice(pos), kind: 'str' });
          pos = line.length;
        } else {
          tokens.push({ text: line.slice(pos, end + 1), kind: 'str' });
          pos = end + 1;
          inRawString = false;
        }
        continue;
      }

      const rest = line.slice(pos);
      const tick = rest.indexOf('`');
      const segment = tick === -1 ? rest : rest.slice(0, tick);

      if (segment.length > 0) {
        tokens.push(...tokenizeGoSegment(segment, pos === 0));
      }

      if (tick === -1) {
        pos = line.length;
      } else {
        const closeTick = rest.indexOf('`', tick + 1);
        if (closeTick === -1) {
          tokens.push({ text: rest.slice(tick), kind: 'str' });
          inRawString = true;
          pos = line.length;
        } else {
          tokens.push({ text: rest.slice(tick, closeTick + 1), kind: 'str' });
          pos += closeTick + 1;
        }
      }
    }

    return tokens.length > 0 ? tokens : [{ text: ' ', kind: 'plain' }];
  });
}

function tokenizeGoSegment(line: string, atLineStart: boolean): CodeToken[] {
  if (atLineStart) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//sigo:') || trimmed.startsWith('//go:')) {
      return [{ text: line, kind: 'dir' }];
    }
    if (trimmed.startsWith('//')) {
      return [{ text: line, kind: 'cmt' }];
    }
  }

  const tokens: CodeToken[] = [];
  const regex =
    /(\/\/.*$)|("(?:\\.|[^"\\])*")|(\b0x[0-9a-fA-F_]+\b|\b\d+\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, idx), kind: 'plain' });
    }

    const text = match[0];
    if (match[1]) {
      tokens.push({ text, kind: 'cmt' });
    } else if (match[2]) {
      tokens.push({ text, kind: 'str' });
    } else if (match[3]) {
      tokens.push({ text, kind: 'num' });
    } else if (match[4]) {
      if (GO_KEYWORDS.has(text)) {
        tokens.push({ text, kind: 'kw' });
      } else if (GO_TYPES.has(text)) {
        tokens.push({ text, kind: 'type' });
      } else {
        tokens.push({ text, kind: 'plain' });
      }
    }
    lastIndex = idx + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: 'plain' });
  }

  return tokens;
}

const GOIR_OPS = new Set([
  'go.func',
  'go.chan.select',
  'go.chan.recv',
  'addi',
  'muli',
  'call',
  'constant',
  'return',
]);

function tokenizeGoIRLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const regex =
    /(@[A-Za-z0-9_.$]+|\^[A-Za-z0-9_]+)|(!go\.[A-Za-z0-9_.<>!]+|\bi64\b|\bi1\b)|(\bgo\.[a-z.]+\b|\baddi\b|\bmuli\b|\bcall\b|\bconstant\b|\breturn\b)|(%[A-Za-z0-9_]+)|(\b\d+\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, idx), kind: 'plain' });
    }
    const text = match[0];
    if (match[1]) {
      tokens.push({ text, kind: 'dir' });
    } else if (match[2]) {
      tokens.push({ text, kind: 'type' });
    } else if (match[3] && GOIR_OPS.has(text)) {
      tokens.push({ text, kind: 'kw' });
    } else if (match[4]) {
      tokens.push({ text, kind: 'str' });
    } else if (match[5]) {
      tokens.push({ text, kind: 'num' });
    } else {
      tokens.push({ text, kind: 'plain' });
    }
    lastIndex = idx + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: 'plain' });
  }
  return tokens.length > 0 ? tokens : [{ text: ' ', kind: 'plain' }];
}

const DEFAULT_VISIBLE_BOARDS = 12;
const JETBRAINS_WIDGET_SCRIPT_URL = 'https://plugins.jetbrains.com/assets/scripts/mp-widget.js';
const JETBRAINS_PLUGIN_ID = 37806;
const JETBRAINS_WIDGET_SELECTOR = '#jetbrains-plugin-install';

interface JetBrainsMarketplaceWidgetApi {
  setupMarketplaceWidget(type: 'install' | 'card', pluginId: number, selector: string): void;
}

declare global {
  interface Window {
    MarketplaceWidget?: JetBrainsMarketplaceWidgetApi;
  }
}

@Component({
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSnackBarModule,
    MatTabsModule,
    MatTooltipModule,
  ],
  selector: 'app-home-page',
  templateUrl: './home.html',
})
export class HomePage implements OnInit, AfterViewInit, OnDestroy {
  private readonly snackBar = inject(MatSnackBar);
  private readonly seo = inject(SeoService);
  private fetchController: AbortController | null = null;
  private destroyed = false;

  protected readonly boardsRepoUrl = BOARDS_REPO_URL;
  protected readonly releasesPageUrl = SIGO_RELEASES_PAGE_URL;
  protected readonly hostPlatforms = HOST_PLATFORMS;
  protected readonly pipelineStages = PIPELINE_STAGES;
  protected readonly codeExamples = CODE_EXAMPLES;
  protected readonly features = FEATURES;
  protected readonly archFamilies = ARCH_FAMILIES;
  protected readonly workflowTabs = WORKFLOW_TABS;
  protected readonly repositories = REPOSITORIES;

  protected readonly releases = signal<ReleasesCatalog>(GENERATED_RELEASES);
  protected readonly selectedPlatform = signal<HostPlatformId>(detectHostPlatform());

  protected readonly boards = signal<BoardEntry[]>(GENERATED_BOARDS);
  protected readonly activeExampleIndex = signal(0);
  protected readonly selectedArch = signal<ArchFilter>('all');
  protected readonly boardSearch = signal('');
  protected readonly showAllBoards = signal(false);
  protected readonly activeWorkflowIndex = signal(0);

  protected readonly goirComparison = GOIR_COMPARISON;
  protected readonly goirGoLines = tokenizeGoCode(GOIR_COMPARISON.goCode);
  protected readonly goirIrLines = GOIR_COMPARISON.goirCode
    .split('\n')
    .map((l) => tokenizeGoIRLine(l));

  protected readonly tokenizedExamples = CODE_EXAMPLES.map((example) =>
    tokenizeGoCode(example.code),
  );

  protected readonly selectedPlatformInfo = computed(
    () =>
      this.hostPlatforms.find((p) => p.id === this.selectedPlatform()) ?? this.hostPlatforms[0],
  );

  protected readonly stableAsset = computed<ReleaseAssetInfo | null>(
    () => this.releases().latestRelease?.assets[this.selectedPlatform()] ?? null,
  );

  protected readonly nightlyAsset = computed<ReleaseAssetInfo | null>(
    () => this.releases().latestNightly?.assets[this.selectedPlatform()] ?? null,
  );

  protected readonly filteredBoards = computed(() => {
    const filter = this.selectedArch();
    const query = this.boardSearch().trim().toLowerCase();

    return this.boards().filter((board) => {
      if (filter !== 'all' && !board.archs.includes(filter)) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = `${board.name} ${board.vendor} ${board.pkg} ${board.mcu} ${board.cpus.join(' ')} ${board.features}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  protected readonly visibleBoards = computed(() => {
    const all = this.filteredBoards();
    const isUnfiltered = this.selectedArch() === 'all' && this.boardSearch().trim().length === 0;
    if (!isUnfiltered || this.showAllBoards() || all.length <= DEFAULT_VISIBLE_BOARDS) {
      return all;
    }
    return all.slice(0, DEFAULT_VISIBLE_BOARDS);
  });

  protected readonly hasHiddenBoards = computed(
    () => this.filteredBoards().length > this.visibleBoards().length,
  );

  protected readonly canCollapseBoards = computed(
    () =>
      this.showAllBoards() &&
      this.selectedArch() === 'all' &&
      this.boardSearch().trim().length === 0 &&
      this.filteredBoards().length > DEFAULT_VISIBLE_BOARDS,
  );

  ngOnInit(): void {
    this.seo.update(HOME_SEO);
    void this.refreshLiveData();
  }

  ngAfterViewInit(): void {
    this.initMarketplaceWidget();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.fetchController?.abort();
  }

  private initMarketplaceWidget(): void {
    if (
      typeof window === 'undefined' ||
      typeof document === 'undefined' ||
      (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
    ) {
      return;
    }

    const mount = () => {
      if (this.destroyed || !document.querySelector(JETBRAINS_WIDGET_SELECTOR)) {
        return;
      }
      window.MarketplaceWidget?.setupMarketplaceWidget(
        'install',
        JETBRAINS_PLUGIN_ID,
        JETBRAINS_WIDGET_SELECTOR,
      );
    };

    if (window.MarketplaceWidget) {
      mount();
      return;
    }

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${JETBRAINS_WIDGET_SCRIPT_URL}"]`,
    );
    if (!script) {
      script = document.createElement('script');
      script.src = JETBRAINS_WIDGET_SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', mount, { once: true });
  }

  private async refreshLiveData(): Promise<void> {
    if (
      typeof window === 'undefined' ||
      typeof fetch !== 'function' ||
      (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
    ) {
      return;
    }

    this.fetchController = new AbortController();
    const { signal: abortSignal } = this.fetchController;

    await Promise.allSettled([
      this.refreshBoards(abortSignal),
      this.refreshReleases(abortSignal),
    ]);
  }

  private async refreshBoards(abortSignal: AbortSignal): Promise<void> {
    try {
      const response = await fetch(BOARDS_README_URL, { signal: abortSignal });
      if (!response.ok) {
        return;
      }
      const parsed = parseBoardsReadme(await response.text());
      if (parsed.length > 0) {
        this.boards.set(parsed);
      }
    } catch {
      // Keep build-time snapshot when offline or aborted.
    }
  }

  private async refreshReleases(abortSignal: AbortSignal): Promise<void> {
    try {
      let goVersion = this.releases().goVersion;
      const [workflowResult, releasesResult] = await Promise.allSettled([
        fetch(SIGO_RELEASE_WORKFLOW_URL, { signal: abortSignal }),
        fetch(SIGO_RELEASES_API_URL, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: abortSignal,
        }),
      ]);

      if (workflowResult.status === 'fulfilled' && workflowResult.value.ok) {
        goVersion = parseGoVersionFromWorkflow(await workflowResult.value.text());
      }

      if (releasesResult.status === 'fulfilled' && releasesResult.value.ok) {
        const payload = await releasesResult.value.json();
        if (Array.isArray(payload)) {
          this.releases.set(parseGitHubReleases(payload, goVersion));
          return;
        }
      }

      if (goVersion !== this.releases().goVersion) {
        this.releases.update((current) => ({ ...current, goVersion }));
      }
    } catch {
      // Keep build-time snapshot when offline or rate-limited.
    }
  }

  protected onPlatformChange(value: HostPlatformId | undefined): void {
    if (value) {
      this.selectedPlatform.set(value);
    }
  }

  protected formatSize(bytes: number): string {
    return formatBytes(bytes);
  }

  protected formatDate(iso: string): string {
    if (!iso) {
      return '';
    }
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  protected onArchChange(value: ArchFilter | undefined): void {
    this.selectedArch.set(value ?? 'all');
  }

  protected onBoardSearch(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.boardSearch.set(input?.value ?? '');
  }

  protected clearBoardSearch(): void {
    this.boardSearch.set('');
  }

  protected toggleShowAllBoards(): void {
    this.showAllBoards.update((show) => !show);
  }

  protected copyText(label: string, text: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    this.snackBar.open(`Copied ${label} to clipboard`, undefined, {
      duration: 2000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }
}
