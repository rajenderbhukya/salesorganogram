import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, input, output, signal,
} from '@angular/core';

let nextId = 0;

/**
 * Right-side slide-in panel (offcanvas).
 *
 *   <app-offcanvas heading="Edit Region" subheading="HEALION" (closed)="panel.set(null)">
 *     ...body (use the global oc-* classes)...
 *     <div offcanvas-footer>...primary action...</div>
 *   </app-offcanvas>
 *
 * Close paths: X button, backdrop click, Esc, or `close()` from the parent
 * (e.g. after a successful save). `closed` fires after the slide-out finishes.
 */
@Component({
  selector: 'app-offcanvas',
  templateUrl: './offcanvas.html',
  styleUrl: './offcanvas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
    '(keydown.tab)': 'trapFocus($event)',
  },
})
export class Offcanvas implements AfterViewInit, OnDestroy {
  /** Title in the green header. */
  readonly heading = input.required<string>();
  /** Small grey line under the title (optional). */
  readonly subheading = input('');
  /** SVG path (24×24, stroke icon) shown in the header tile. */
  readonly icon = input('M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z');
  /** md = 400px, lg = 520px (use lg for repeating rows). */
  readonly size = input<'md' | 'lg'>('md');

  readonly closed = output<void>();

  readonly leaving = signal(false);
  readonly titleId = `oc-title-${++nextId}`;

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly opener = document.activeElement as HTMLElement | null;
  private timer?: ReturnType<typeof setTimeout>;

  ngAfterViewInit() {
    const first = this.el.nativeElement.querySelector<HTMLElement>('.oc__body input, .oc__body select, .oc__body textarea');
    (first ?? this.el.nativeElement.querySelector<HTMLElement>('.oc__x'))?.focus();
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
    this.opener?.focus?.();
  }

  close() {
    if (this.leaving()) return;
    this.leaving.set(true);
    this.timer = setTimeout(() => this.closed.emit(), 180);
  }

  /** Keep Tab / Shift+Tab inside the panel while it is open. */
  trapFocus(e: Event) {
    const ev = e as KeyboardEvent;
    const nodes = Array.from(this.el.nativeElement.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [role="combobox"]:not([aria-disabled="true"])',
    ));
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (ev.shiftKey && active === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && active === last) { ev.preventDefault(); first.focus(); }
  }
}
