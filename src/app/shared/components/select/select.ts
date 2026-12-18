import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, computed, effect, forwardRef,
  inject, input, linkedSignal, output, signal, viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export type SelectTone = 'green' | 'amber' | 'blue' | 'slate' | 'red';

export interface SelectOption {
  value: string;
  label: string;
  /** second line, e.g. "Positions complete" */
  sub?: string;
  tone?: SelectTone;
  /** 24×24 stroke-icon path, overrides the select's default icon */
  icon?: string;
}

const CHEVRON = 'm6 9 6 6 6-6';
const DEFAULT_ICON = 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z';

/**
 * Glass dropdown that replaces the native <select>: icon tiles, title + subtitle, tick on the chosen row,
 * optional type-to-search. Works with `formControlName` / `ngModel` and with `[value]` + `(valueChange)`.
 *
 *   <app-select [options]="opts()" [value]="x()" (valueChange)="x.set($event)" heading="Region" icon="..." />
 *   <app-select formControlName="phq" [options]="opts()" placeholder="Select primary HQ" />
 *
 * The list is drawn in <body>, so it is never clipped by an offcanvas or a scrolling card.
 */
@Component({
  selector: 'app-select',
  templateUrl: './select.html',
  styleUrl: './select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => AppSelect), multi: true }],
  host: { '[class.is-pill]': "variant() === 'pill'" },
})
export class AppSelect implements ControlValueAccessor {
  readonly options = input<SelectOption[]>([]);
  /** one-way input; the chosen value lives in `current` (also written by forms) */
  readonly value = input('');
  /** emits only when the user picks a row (never for programmatic writes) */
  readonly valueChange = output<string>();
  readonly current = linkedSignal(() => this.value());
  readonly placeholder = input('Select');
  /** small caps title at the top of the list, e.g. "VIEW AS ROLE" */
  readonly heading = input('');
  readonly icon = input(DEFAULT_ICON);
  readonly variant = input<'ui' | 'oc' | 'pill'>('ui');
  /** force search on/off; by default it appears when there are more than 4 options */
  readonly search = input<boolean | null>(null);
  readonly ariaLabel = input('');
  readonly inputId = input('');
  readonly minWidth = input(0);

  readonly disabled = signal(false);
  readonly open = signal(false);
  readonly query = signal('');
  readonly active = signal(0);
  readonly pos = signal<{ left: number; width: number; top?: number; bottom?: number; maxH: number }>({ left: 0, width: 0, maxH: 280 });

  readonly chevron = CHEVRON;
  readonly searchable = computed(() => this.search() ?? this.options().length > 4);
  readonly selected = computed(() => this.options().find(o => o.value === this.current()) ?? null);
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.options().filter(o => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(q)) : this.options();
  });

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly trigger = viewChild<ElementRef<HTMLElement>>('trigger');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly searchEl = viewChild<ElementRef<HTMLInputElement>>('searchEl');

  /** the open list element, once moved to <body> */
  private floating?: HTMLElement;
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};
  private readonly onScroll = (e: Event) => {
    if (this.panel()?.nativeElement.contains(e.target as Node)) return;
    this.place();
  };

  constructor() {
    // draw the list in <body> so no parent (overflow / backdrop-filter) can clip or offset it
    effect(() => {
      const el = this.panel()?.nativeElement;
      this.floating = el;
      if (el && el.parentElement !== document.body) document.body.appendChild(el);
    });
    effect(() => {
      if (this.open() && this.searchable()) queueMicrotask(() => this.searchEl()?.nativeElement.focus());
    });
    // the list lives in <body>, so remove it too if the select is destroyed while open
    inject(DestroyRef).onDestroy(() => { this.unbind(); this.floating?.remove(); });
  }

  // ---- ControlValueAccessor ----
  writeValue(v: unknown) { this.current.set(v == null ? '' : String(v)); }
  registerOnChange(fn: (v: string) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(d: boolean) { this.disabled.set(d); }

  // ---- open / close ----
  toggle() { this.open() ? this.close() : this.show(); }

  show() {
    if (this.disabled() || this.open()) return;
    this.query.set('');
    const i = this.filtered().findIndex(o => o.value === this.current());
    this.active.set(Math.max(0, i));
    this.place();
    this.open.set(true);
    document.addEventListener('scroll', this.onScroll, true);
    queueMicrotask(() => this.scrollActive());
  }

  close(refocus = false) {
    if (!this.open()) return;
    this.open.set(false);
    this.unbind();
    this.onTouched();
    if (refocus) this.trigger()?.nativeElement.focus();
  }

  private unbind() { document.removeEventListener('scroll', this.onScroll, true); }

  @HostListener('window:resize') place() {
    const t = this.trigger()?.nativeElement;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, this.minWidth()), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    if (below < 210 && above > below) this.pos.set({ left, width, bottom: window.innerHeight - r.top + 6, maxH: Math.min(300, above) });
    else this.pos.set({ left, width, top: r.bottom + 6, maxH: Math.min(300, Math.max(160, below)) });
  }

  @HostListener('document:mousedown', ['$event']) outside(e: MouseEvent) {
    if (!this.open()) return;
    const t = e.target as Node;
    if (this.host.nativeElement.contains(t) || this.panel()?.nativeElement.contains(t)) return;
    this.close();
  }

  // ---- choose ----
  pick(o: SelectOption) {
    this.current.set(o.value);
    this.onChange(o.value);
    this.valueChange.emit(o.value);
    this.close(true);
  }

  onKey(e: KeyboardEvent) {
    const list = this.filtered();
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!this.open()) { this.show(); return; }
        const d = e.key === 'ArrowDown' ? 1 : -1;
        this.active.set((this.active() + d + list.length) % Math.max(1, list.length));
        this.scrollActive();
        break;
      }
      case 'Enter':
      case ' ':
        if (e.key === ' ' && this.open() && this.searchable()) return; // space belongs to the search box
        e.preventDefault();
        if (!this.open()) this.show();
        else if (list[this.active()]) this.pick(list[this.active()]);
        break;
      case 'Escape':
        if (this.open()) { e.preventDefault(); e.stopPropagation(); this.close(true); }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  onSearch(v: string) {
    this.query.set(v);
    this.active.set(0);
  }

  private scrollActive() {
    this.panel()?.nativeElement.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }
}
