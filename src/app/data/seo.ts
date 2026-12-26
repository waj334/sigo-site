import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export const SITE_ORIGIN = 'https://si-go.dev';

export const HOME_SEO = {
  title: 'SiGo — Bare-Metal Go Compiler for ARM Cortex-M, RISC-V & Xtensa',
  description:
    'Go compiled straight to bare-metal silicon. SiGo is a Go compiler and complete embedded toolchain powered by MLIR and LLVM. Write idiomatic Go—goroutines, channels, generics, closures, and standard tests—and deploy directly to microcontrollers with zero RTOS boilerplate.',
  path: '/',
};

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  update(params: { title: string; description: string; path: string }): void {
    const url = `${SITE_ORIGIN}${params.path.startsWith('/') ? params.path : '/' + params.path}`;
    this.title.setTitle(params.title);
    this.meta.updateTag({ name: 'description', content: params.description });
    this.meta.updateTag({ property: 'og:title', content: params.title });
    this.meta.updateTag({ property: 'og:description', content: params.description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'twitter:title', content: params.title });
    this.meta.updateTag({ name: 'twitter:description', content: params.description });

    const head = this.document?.head;
    if (head) {
      let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = this.document.createElement('link');
        link.setAttribute('rel', 'canonical');
        head.appendChild(link);
      }
      link.setAttribute('href', url);
    }
  }
}
