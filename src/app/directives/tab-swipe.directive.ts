import {
  Directive,
  ElementRef,
  OnDestroy,
  OnInit,
  effect,
  inject,
  input,
  output,
} from '@angular/core';

const SWIPE_MIN_DISTANCE_PX = 48;
const SWIPE_MAX_DURATION_MS = 600;
const SWIPE_AXIS_RATIO = 1.5;
const SCROLL_TOLERANCE_PX = 2;

const TAB_HEADER_SELECTOR = '.mat-mdc-tab-header, .example-file-bar';
const TAB_SCROLL_CONTAINER_SELECTOR = '.mat-mdc-tab-label-container, .example-file-bar';
const ACTIVE_TAB_SELECTOR = '[role="tab"][aria-selected="true"], .mdc-tab--active, .example-file-tab.is-active';

@Directive({
  selector: '[appTabSwipe]',
})
export class TabSwipeDirective implements OnInit, OnDestroy {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly tabSwipeIndex = input.required<number>();
  readonly tabSwipeCount = input.required<number>();
  readonly tabSwipeIndexChange = output<number>();

  private initialized = false;
  private tracking = false;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private scrollableEl: HTMLElement | null = null;
  private startScrollLeft = 0;
  private maxScrollLeft = 0;

  private readonly onTouchStartBound = (e: TouchEvent) => this.handleTouchStart(e);
  private readonly onTouchEndBound = (e: TouchEvent) => this.handleTouchEnd(e);
  private readonly onTouchCancelBound = () => this.resetTracking();

  constructor() {
    effect(() => {
      // Read the signal so this effect re-runs whenever the active tab changes.
      this.tabSwipeIndex();
      if (!this.initialized) {
        this.initialized = true;
        return;
      }
      this.scheduleScrollActiveTabIntoView();
    });
  }

  ngOnInit(): void {
    const el = this.hostRef.nativeElement;
    el.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    el.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    el.addEventListener('touchcancel', this.onTouchCancelBound, { passive: true });
  }

  ngOnDestroy(): void {
    const el = this.hostRef.nativeElement;
    el.removeEventListener('touchstart', this.onTouchStartBound);
    el.removeEventListener('touchend', this.onTouchEndBound);
    el.removeEventListener('touchcancel', this.onTouchCancelBound);
  }

  private handleTouchStart(event: TouchEvent): void {
    if (event.touches.length !== 1) {
      this.resetTracking();
      return;
    }

    const target = event.target instanceof Element ? event.target : null;
    // Touching the tab bar itself should scroll the tab bar, not swipe pages.
    if (target?.closest(TAB_HEADER_SELECTOR)) {
      this.resetTracking();
      return;
    }

    const touch = event.touches[0];
    this.tracking = true;
    this.startX = touch.clientX;
    this.startY = touch.clientY;
    this.startTime = Date.now();

    const scrollable = this.findHorizontallyScrollableAncestor(target);
    this.scrollableEl = scrollable;
    if (scrollable) {
      this.startScrollLeft = scrollable.scrollLeft;
      this.maxScrollLeft = Math.max(0, scrollable.scrollWidth - scrollable.clientWidth);
    } else {
      this.startScrollLeft = 0;
      this.maxScrollLeft = 0;
    }
  }

  private handleTouchEnd(event: TouchEvent): void {
    if (!this.tracking || event.changedTouches.length !== 1) {
      this.resetTracking();
      return;
    }

    const touch = event.changedTouches[0];
    const dx = touch.clientX - this.startX;
    const dy = touch.clientY - this.startY;
    const dt = Date.now() - this.startTime;
    const scrollable = this.scrollableEl;
    const startScrollLeft = this.startScrollLeft;
    const maxScrollLeft = this.maxScrollLeft;

    this.resetTracking();

    if (
      dt > SWIPE_MAX_DURATION_MS ||
      Math.abs(dx) < SWIPE_MIN_DISTANCE_PX ||
      Math.abs(dx) <= Math.abs(dy) * SWIPE_AXIS_RATIO
    ) {
      return;
    }

    // If the touch began inside a horizontally scrollable code/command block,
    // let horizontal code scrolling take precedence unless the user is already
    // at the scroll boundary and did not scroll the block during this gesture.
    if (scrollable) {
      if (Math.abs(scrollable.scrollLeft - startScrollLeft) > SCROLL_TOLERANCE_PX) {
        return;
      }
      if (dx < 0 && startScrollLeft < maxScrollLeft - SCROLL_TOLERANCE_PX) {
        return;
      }
      if (dx > 0 && startScrollLeft > SCROLL_TOLERANCE_PX) {
        return;
      }
    }

    const count = this.tabSwipeCount();
    if (count <= 1) {
      return;
    }

    const current = this.tabSwipeIndex();
    const next = dx < 0 ? Math.min(current + 1, count - 1) : Math.max(current - 1, 0);
    if (next !== current) {
      this.tabSwipeIndexChange.emit(next);
    }
  }

  private resetTracking(): void {
    this.tracking = false;
    this.scrollableEl = null;
  }

  private findHorizontallyScrollableAncestor(start: Element | null): HTMLElement | null {
    const host = this.hostRef.nativeElement;
    let node: Element | null = start;
    while (node && node !== host) {
      if (node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 1) {
        const overflowX =
          typeof window !== 'undefined' ? window.getComputedStyle(node).overflowX : '';
        if (overflowX === 'auto' || overflowX === 'scroll') {
          return node;
        }
      }
      node = node.parentElement;
    }
    return null;
  }

  private scheduleScrollActiveTabIntoView(): void {
    const run = () => {
      const host = this.hostRef.nativeElement;
      const container = host.querySelector<HTMLElement>(TAB_SCROLL_CONTAINER_SELECTOR);
      const activeTab = host.querySelector<HTMLElement>(ACTIVE_TAB_SELECTOR);
      if (!container || !activeTab || container.scrollWidth <= container.clientWidth + 1) {
        return;
      }
      const containerRect = container.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      const tabCenter = tabRect.left - containerRect.left + container.scrollLeft + tabRect.width / 2;
      const targetLeft = Math.max(
        0,
        Math.min(tabCenter - container.clientWidth / 2, container.scrollWidth - container.clientWidth),
      );
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ left: targetLeft, behavior: 'smooth' });
      } else {
        container.scrollLeft = targetLeft;
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      queueMicrotask(run);
    }
  }
}
