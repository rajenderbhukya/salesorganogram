import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/**
 * Sliding glass pill behind a row of tab buttons (same effect as the header navigation).
 * Put it on the tab container; the active button must carry the `on` class.
 *
 *   <div class="ui-tabs" uiSlideTabs> <button [class.on]="...">…</button> </div>
 */
@Directive({ selector: '[uiSlideTabs]' })
export class SlideTabsDirective implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private slider!: HTMLElement;
  private mo?: MutationObserver;
  private ro?: ResizeObserver;
  private raf = 0;

  ngAfterViewInit(): void {
    this.slider = document.createElement('span');
    this.slider.className = 'ui-tabs__slider';
    this.slider.setAttribute('aria-hidden', 'true');
    this.host.prepend(this.slider);

    this.mo = new MutationObserver(() => this.schedule());
    this.mo.observe(this.host, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.schedule());
      this.ro.observe(this.host);
    }
    document.fonts?.ready.then(() => this.schedule());
    this.schedule();
  }

  ngOnDestroy(): void {
    this.mo?.disconnect();
    this.ro?.disconnect();
    cancelAnimationFrame(this.raf);
  }

  private schedule() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => this.measure());
  }

  private measure() {
    const on = this.host.querySelector<HTMLElement>('.on');
    if (!on) { this.slider.style.opacity = '0'; return; }
    this.slider.style.width = `${on.offsetWidth}px`;
    this.slider.style.transform = `translateX(${on.offsetLeft}px)`;
    this.slider.style.opacity = '1';
    // first measurement: place without animating from 0
    if (!this.slider.classList.contains('is-ready')) {
      requestAnimationFrame(() => this.slider.classList.add('is-ready'));
    }
  }
}
