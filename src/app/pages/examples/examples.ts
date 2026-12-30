import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import type { ArchFilter } from '../../data/boards-parser';
import { highlightCode, renderDocMarkdown } from '../../data/docs-markdown';
import {
  EXAMPLE_CATEGORIES,
  ExampleCategoryId,
  ExampleEntry,
  ExampleFile,
  SIGO_EXAMPLES_REPO_URL,
  filterExamples,
} from '../../data/examples-model';
import { GENERATED_EXAMPLES } from '../../data/examples.generated';
import { TabSwipeDirective } from '../../directives/tab-swipe.directive';
import { HOME_SEO, SeoService } from '../../data/seo';

export interface ExampleVendorGroup {
  vendor: string;
  items: ExampleEntry[];
}

export interface HighlightedCodeLine {
  number: number;
  html: SafeHtml;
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
    MatTooltipModule,
    RouterLink,
    TabSwipeDirective,
  ],
  selector: 'app-examples-page',
  templateUrl: './examples.html',
})
export class ExamplesPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly snackBar = inject(MatSnackBar);
  private readonly seo = inject(SeoService);

  private routeSub: Subscription | null = null;

  protected readonly examplesRepoUrl = SIGO_EXAMPLES_REPO_URL;
  protected readonly categories = EXAMPLE_CATEGORIES;
  protected readonly allExamples = GENERATED_EXAMPLES;

  protected readonly selectedArch = signal<ArchFilter>('all');
  protected readonly selectedCategory = signal<ExampleCategoryId>('all');
  protected readonly searchQuery = signal<string>('');
  protected readonly selectedId = signal<string>(GENERATED_EXAMPLES[0]?.id ?? '');
  protected readonly selectedFileIndex = signal<number>(0);

  protected readonly filteredExamples = computed<ExampleEntry[]>(() =>
    filterExamples(this.allExamples, {
      arch: this.selectedArch(),
      category: this.selectedCategory(),
      query: this.searchQuery(),
    }),
  );

  protected readonly vendorGroups = computed<ExampleVendorGroup[]>(() => {
    const groups = new Map<string, ExampleEntry[]>();
    for (const ex of this.filteredExamples()) {
      const list = groups.get(ex.vendor);
      if (list) {
        list.push(ex);
      } else {
        groups.set(ex.vendor, [ex]);
      }
    }
    return Array.from(groups.entries()).map(([vendor, items]) => ({ vendor, items }));
  });

  protected readonly activeExample = computed<ExampleEntry | null>(() => {
    const id = this.selectedId();
    const filtered = this.filteredExamples();
    return (
      filtered.find((e) => e.id === id) ??
      this.allExamples.find((e) => e.id === id) ??
      filtered[0] ??
      this.allExamples[0] ??
      null
    );
  });

  protected readonly activeFile = computed<ExampleFile | null>(() => {
    const ex = this.activeExample();
    if (!ex || ex.files.length === 0) {
      return null;
    }
    const idx = this.selectedFileIndex();
    return ex.files[idx] ?? ex.files[0];
  });

  protected readonly activeFileLines = computed<HighlightedCodeLine[]>(() => {
    const file = this.activeFile();
    if (!file || file.lang === 'md') {
      return [];
    }
    const highlighted = highlightCode(file.content, file.lang);
    return highlighted.split('\n').map((lineHtml, i) => ({
      number: i + 1,
      html: this.sanitizer.bypassSecurityTrustHtml(lineHtml || ' '),
    }));
  });

  protected readonly activeMarkdownHtml = computed<SafeHtml | null>(() => {
    const file = this.activeFile();
    if (!file || file.lang !== 'md') {
      return null;
    }
    return this.sanitizer.bypassSecurityTrustHtml(renderDocMarkdown(file.content).html);
  });

  protected readonly activeFileGithubUrl = computed<string>(() => {
    const ex = this.activeExample();
    const file = this.activeFile();
    if (!ex || !file) {
      return SIGO_EXAMPLES_REPO_URL;
    }
    return `https://github.com/waj334/sigo/blob/development/examples/${ex.id}/${file.path}`;
  });

  protected readonly hasActiveFilters = computed(
    () =>
      this.selectedArch() !== 'all' ||
      this.selectedCategory() !== 'all' ||
      this.searchQuery().trim().length > 0,
  );

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe((params) => {
      const requestedId = params.get('id');
      const exactMatch = requestedId
        ? this.allExamples.find((e) => e.id === requestedId)
        : undefined;
      const prefixMatch =
        !exactMatch && requestedId
          ? this.allExamples.find((e) => e.id.startsWith(`${requestedId}/`))
          : undefined;
      if (prefixMatch && requestedId) {
        const lastSegment = requestedId.split('/').pop() ?? '';
        this.searchQuery.set(lastSegment);
      }
      const chosen = exactMatch ?? prefixMatch ?? this.allExamples[0];
      if (chosen) {
        this.selectedId.set(chosen.id);
        this.selectedFileIndex.set(0);
        this.seo.update({
          title: requestedId
            ? `${chosen.title} — SiGo Examples`
            : 'Examples — SiGo Bare-Metal Go Compiler',
          description: requestedId
            ? chosen.description
            : `Browse ${this.allExamples.length} bare-metal Go firmware examples for ARM Cortex-M, RISC-V, and Xtensa—including QEMU goroutines, dual-core AMP/SMP, USB, displays, Wi-Fi, and BLE.`,
          path: requestedId ? `/examples/${chosen.id}` : '/examples',
        });
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.seo.update(HOME_SEO);
  }

  protected selectExample(ex: ExampleEntry): void {
    this.selectedId.set(ex.id);
    this.selectedFileIndex.set(0);
    void this.router.navigate(['/examples', ...ex.id.split('/')]);
  }

  protected selectFile(index: number): void {
    this.selectedFileIndex.set(index);
  }

  protected onArchChange(value: ArchFilter | undefined): void {
    this.selectedArch.set(value ?? 'all');
    this.ensureValidSelection();
  }

  protected onCategoryChange(value: ExampleCategoryId | undefined): void {
    this.selectedCategory.set(value ?? 'all');
    this.ensureValidSelection();
  }

  protected onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.searchQuery.set(input?.value ?? '');
    this.ensureValidSelection();
  }

  protected clearSearch(): void {
    this.searchQuery.set('');
    this.ensureValidSelection();
  }

  protected resetFilters(): void {
    this.selectedArch.set('all');
    this.selectedCategory.set('all');
    this.searchQuery.set('');
  }

  private ensureValidSelection(): void {
    const filtered = this.filteredExamples();
    if (filtered.length > 0 && !filtered.some((e) => e.id === this.selectedId())) {
      this.selectedId.set(filtered[0].id);
      this.selectedFileIndex.set(0);
    }
  }

  protected fileIcon(file: ExampleFile): string {
    switch (file.lang) {
      case 'go':
        return 'code';
      case 'yaml':
        return 'tune';
      case 'ld':
        return 'memory';
      case 'md':
        return 'description';
      default:
        return 'article';
    }
  }

  protected archLabel(arch: string): string {
    if (arch === 'arm') return 'ARM Cortex-M';
    if (arch === 'riscv') return 'RISC-V';
    if (arch === 'xtensa') return 'Xtensa';
    return arch;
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
