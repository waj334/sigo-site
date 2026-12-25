import { TestBed } from '@angular/core/testing';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } }],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the SiGo hero headline', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('bare-metal silicon');
  });

  it('should filter boards by architecture using Material chips', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const allCount = el.querySelectorAll('.board-card').length;
    expect(allCount).toBeGreaterThan(6);

    const riscvOption = Array.from(el.querySelectorAll('mat-chip-option')).find(
      (chip) => chip.textContent?.trim() === 'RISC-V',
    ) as HTMLElement;
    const riscvBtn = riscvOption.querySelector('button') ?? riscvOption;
    riscvBtn.click();
    fixture.detectChanges();

    const riscvCards = el.querySelectorAll('.board-card');
    expect(riscvCards.length).toBeGreaterThan(0);
    expect(riscvCards.length).toBeLessThan(allCount);
  });

  it('should switch interactive Material code example tabs', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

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
});
