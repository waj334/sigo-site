import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TabSwipeDirective } from './tab-swipe.directive';

@Component({
  imports: [TabSwipeDirective],
  template: `
    <div
      class="host"
      appTabSwipe
      [tabSwipeIndex]="index()"
      [tabSwipeCount]="3"
      (tabSwipeIndexChange)="index.set($event)"
    >
      <div class="mat-mdc-tab-header">
        <button class="tab-btn">Tab 0</button>
      </div>
      <div class="body">
        <pre class="code" style="overflow-x: auto">code</pre>
      </div>
    </div>
  `,
})
class TestHostComponent {
  readonly index = signal(1);
}

function dispatchTouch(
  target: Element,
  type: 'touchstart' | 'touchend',
  clientX: number,
  clientY: number,
): void {
  const touch = { clientX, clientY } as Touch;
  const event = new Event(type, { bubbles: true, cancelable: true }) as unknown as TouchEvent;
  Object.defineProperty(event, type === 'touchstart' ? 'touches' : 'changedTouches', {
    value: [touch],
  });
  target.dispatchEvent(event);
}

describe('TabSwipeDirective', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();
  });

  it('switches to next tab on swipe left and previous tab on swipe right', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.body') as HTMLElement;

    // Swipe left (dx = -80) -> index 1 -> 2
    dispatchTouch(body, 'touchstart', 200, 100);
    dispatchTouch(body, 'touchend', 120, 105);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(2);

    // Swipe left again at last tab -> stays at 2
    dispatchTouch(body, 'touchstart', 200, 100);
    dispatchTouch(body, 'touchend', 100, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(2);

    // Swipe right (dx = +90) -> index 2 -> 1
    dispatchTouch(body, 'touchstart', 100, 100);
    dispatchTouch(body, 'touchend', 190, 104);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);

    // Swipe right -> index 1 -> 0, then stays clamped at 0
    dispatchTouch(body, 'touchstart', 100, 100);
    dispatchTouch(body, 'touchend', 190, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(0);

    dispatchTouch(body, 'touchstart', 100, 100);
    dispatchTouch(body, 'touchend', 190, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(0);
  });

  it('ignores vertical scrolls, short gestures, and touches inside the tab header', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.body') as HTMLElement;
    const tabBtn = fixture.nativeElement.querySelector('.tab-btn') as HTMLElement;

    // Mostly vertical gesture
    dispatchTouch(body, 'touchstart', 200, 100);
    dispatchTouch(body, 'touchend', 140, 220);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);

    // Too short horizontally
    dispatchTouch(body, 'touchstart', 200, 100);
    dispatchTouch(body, 'touchend', 170, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);

    // Gesture starting on the tab header itself
    dispatchTouch(tabBtn, 'touchstart', 200, 20);
    dispatchTouch(tabBtn, 'touchend', 100, 20);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);
  });

  it('does not hijack horizontal scrolling inside overflowing code blocks until at boundary', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    const code = fixture.nativeElement.querySelector('.code') as HTMLElement;

    Object.defineProperty(code, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(code, 'scrollWidth', { configurable: true, value: 600 });

    // Starts at scrollLeft = 0 with room to scroll right: swipe left should NOT switch tabs
    code.scrollLeft = 0;
    dispatchTouch(code, 'touchstart', 220, 100);
    code.scrollLeft = 80;
    dispatchTouch(code, 'touchend', 120, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);

    // Already at right edge (scrollLeft = 300): swipe left switches to next tab (1 -> 2)
    code.scrollLeft = 300;
    dispatchTouch(code, 'touchstart', 220, 100);
    dispatchTouch(code, 'touchend', 120, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(2);

    // Already at left edge (scrollLeft = 0): swipe right switches to previous tab (2 -> 1)
    code.scrollLeft = 0;
    dispatchTouch(code, 'touchstart', 100, 100);
    dispatchTouch(code, 'touchend', 200, 100);
    fixture.detectChanges();
    expect(fixture.componentInstance.index()).toBe(1);
  });
});
