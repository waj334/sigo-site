import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';
import { DOCS_CATALOG, DOC_BY_SLUG, DocEntryMeta } from '../../data/docs-catalog';
import { GENERATED_DOCS } from '../../data/docs.generated';
import { RenderedDoc, renderDocMarkdown } from '../../data/docs-markdown';
import { HOME_SEO, SeoService } from '../../data/seo';

@Component({
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDividerModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink,
    RouterLinkActive,
  ],
  selector: 'app-docs-page',
  templateUrl: './docs.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocsPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly snackBar = inject(MatSnackBar);
  private readonly seo = inject(SeoService);

  private routeSub: Subscription | null = null;
  private fragmentSub: Subscription | null = null;
  private fetchController: AbortController | null = null;

  protected readonly catalog = DOCS_CATALOG;
  protected readonly activeSlug = signal<string>('index');
  protected readonly docsContent = signal<Record<string, string>>({ ...GENERATED_DOCS });

  protected readonly activeDoc = computed<DocEntryMeta>(
    () => DOC_BY_SLUG[this.activeSlug()] ?? DOCS_CATALOG[0],
  );

  protected readonly rendered = computed<RenderedDoc>(() => {
    const slug = this.activeDoc().slug;
    const md = this.docsContent()[slug] ?? GENERATED_DOCS[slug] ?? '';
    return renderDocMarkdown(md);
  });

  protected readonly safeHtml = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.rendered().html),
  );

  protected readonly prevDoc = computed<DocEntryMeta | null>(() => {
    const idx = DOCS_CATALOG.findIndex((d) => d.slug === this.activeDoc().slug);
    return idx > 0 ? DOCS_CATALOG[idx - 1] : null;
  });

  protected readonly nextDoc = computed<DocEntryMeta | null>(() => {
    const idx = DOCS_CATALOG.findIndex((d) => d.slug === this.activeDoc().slug);
    return idx >= 0 && idx < DOCS_CATALOG.length - 1 ? DOCS_CATALOG[idx + 1] : null;
  });

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe((params) => {
      const requested = params.get('slug') ?? 'index';
      const doc = DOC_BY_SLUG[requested] ?? DOCS_CATALOG[0];
      this.activeSlug.set(doc.slug);
      this.seo.update({
        title: `${doc.title} — SiGo Documentation`,
        description: doc.summary,
        path: `/docs/${doc.slug}`,
      });
      void this.refreshDocFromGitHub(doc);

      const frag = this.route.snapshot.fragment;
      if (
        !frag &&
        typeof window !== 'undefined' &&
        typeof window.scrollTo === 'function' &&
        !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
      ) {
        window.scrollTo({ top: 0 });
      }
    });

    this.fragmentSub = this.route.fragment.subscribe((frag) => {
      if (frag) {
        this.scrollToHeading(frag);
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.fragmentSub?.unsubscribe();
    this.fetchController?.abort();
    this.seo.update(HOME_SEO);
  }

  private async refreshDocFromGitHub(doc: DocEntryMeta): Promise<void> {
    if (
      typeof window === 'undefined' ||
      typeof fetch !== 'function' ||
      (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
    ) {
      return;
    }

    this.fetchController?.abort();
    this.fetchController = new AbortController();

    try {
      const res = await fetch(doc.rawUrl, { signal: this.fetchController.signal });
      if (!res.ok) {
        return;
      }
      const markdown = (await res.text()).replace(/\r\n/g, '\n');
      const current = (this.docsContent()[doc.slug] ?? '').replace(/\r\n/g, '\n');
      if (markdown.trim() && markdown.trimEnd() !== current.trimEnd()) {
        this.docsContent.update((map) => ({ ...map, [doc.slug]: markdown }));
      }
    } catch {
      // Keep build-time snapshot when offline or aborted.
    }
  }

  protected onArticleClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return;
    }

    const copyBtn = target.closest<HTMLButtonElement>('button[data-copy-index]');
    if (copyBtn) {
      const idx = Number(copyBtn.dataset['copyIndex']);
      const code = this.rendered().codeBlocks[idx];
      if (typeof code === 'string') {
        this.copyCode(code, copyBtn);
      }
      return;
    }

    const docLink = target.closest<HTMLAnchorElement>('a[data-doc-slug]');
    if (docLink) {
      // Allow modifier-clicks (new tab) to behave natively.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      const slug = docLink.dataset['docSlug'];
      const fragment = docLink.dataset['docFragment'] || undefined;
      if (slug) {
        void this.router.navigate(['/docs', slug], { fragment });
      }
      return;
    }

    const appLink = target.closest<HTMLAnchorElement>('a[data-app-route]');
    if (appLink) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      const routePath = appLink.dataset['appRoute'];
      if (routePath) {
        void this.router.navigateByUrl(routePath);
      }
      return;
    }

    const anchorLink = target.closest<HTMLAnchorElement>('a[data-doc-anchor]');
    if (anchorLink) {
      event.preventDefault();
      const id = anchorLink.dataset['docAnchor'];
      if (id) {
        if (this.route.snapshot.fragment === id) {
          this.scrollToHeading(id);
        } else {
          void this.router.navigate([], {
            relativeTo: this.route,
            fragment: id,
            replaceUrl: false,
          });
        }
      }
    }
  }

  protected jumpToHeading(event: Event, id: string): void {
    event.preventDefault();
    if (this.route.snapshot.fragment === id) {
      this.scrollToHeading(id);
    } else {
      void this.router.navigate([], {
        relativeTo: this.route,
        fragment: id,
      });
    }
  }

  private scrollToHeading(id: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 0);
  }

  private copyCode(code: string, button: HTMLButtonElement): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    }
    const prev = button.textContent;
    button.textContent = 'Copied';
    button.classList.add('is-copied');
    setTimeout(() => {
      button.textContent = prev ?? 'Copy';
      button.classList.remove('is-copied');
    }, 1600);
    this.snackBar.open('Copied code to clipboard', undefined, {
      duration: 2000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }
}
