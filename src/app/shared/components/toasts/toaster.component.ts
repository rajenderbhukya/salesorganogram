import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IToastInterface } from '../../../core/modals/toast';
import { CoreService } from '../../../core/services/core.services';

type Kind = 'success' | 'error' | 'warning';

interface Toast {
  id: number;
  kind: Kind;
  message: string;
  leaving: boolean;
  /** bumped when the same message is shown again, restarts the progress bar */
  tick: number;
  duration: number;
}

const DURATION: Record<Kind, number> = { success: 3000, warning: 4500, error: 5500 };
const TITLE: Record<Kind, string> = { success: 'Success', warning: 'Warning', error: 'Error' };
const MAX_VISIBLE = 3;
const LEAVE_MS = 220;

/**
 * Global toast host. Mount once (`<app-toaster />` in app.html) and show messages from anywhere with
 * `CoreService.success() / error() / warning()`.
 *
 * - top-centre, glass card, one clean icon per type
 * - the same message shown twice is not stacked, its timer just restarts
 * - hover pauses the timer
 */
@Component({
  selector: 'app-toaster',
  templateUrl: './toaster.component.html',
  styleUrl: './toaster.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToasterComponent {
  readonly toasts = signal<Toast[]>([]);
  readonly title = TITLE;

  private seq = 0;
  private readonly timers = new Map<number, { handle: ReturnType<typeof setTimeout>; started: number; left: number }>();

  constructor() {
    inject(CoreService).showToast
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(t => this.show(t));
    inject(DestroyRef).onDestroy(() => this.timers.forEach(t => clearTimeout(t.handle)));
  }

  private show({ type, message }: IToastInterface) {
    const text = message?.trim();
    if (!text) return;
    const kind: Kind = type === 'success' || type === 'warning' ? type : 'error';

    const same = this.toasts().find(t => t.kind === kind && t.message === text && !t.leaving);
    if (same) {
      this.toasts.update(list => list.map(t => (t.id === same.id ? { ...t, tick: t.tick + 1 } : t)));
      this.arm(same.id, same.duration);
      return;
    }

    const toast: Toast = { id: ++this.seq, kind, message: text, leaving: false, tick: 0, duration: DURATION[kind] };
    this.toasts.update(list => [...list, toast]);
    this.arm(toast.id, toast.duration);

    const extra = this.toasts().filter(t => !t.leaving).length - MAX_VISIBLE;
    if (extra > 0) this.toasts().filter(t => !t.leaving).slice(0, extra).forEach(t => this.dismiss(t.id));
  }

  private arm(id: number, ms: number) {
    this.clear(id);
    this.timers.set(id, { handle: setTimeout(() => this.dismiss(id), ms), started: Date.now(), left: ms });
  }

  private clear(id: number) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t.handle);
    this.timers.delete(id);
  }

  pause(id: number) {
    const t = this.timers.get(id);
    if (!t) return;
    clearTimeout(t.handle);
    t.left = Math.max(400, t.left - (Date.now() - t.started));
  }

  resume(id: number) {
    const t = this.timers.get(id);
    if (!t) return;
    t.started = Date.now();
    t.handle = setTimeout(() => this.dismiss(id), t.left);
  }

  dismiss(id: number) {
    this.clear(id);
    this.toasts.update(list => list.map(t => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => this.toasts.update(list => list.filter(t => t.id !== id)), LEAVE_MS);
  }

}
