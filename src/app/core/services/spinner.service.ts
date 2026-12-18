import { Injectable, computed, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';

/**
 * Global loader state. Calls are counted, so overlapping requests keep the loader
 * visible until the last one finishes.
 */
@Injectable({ providedIn: 'root' })
export class SpinnerService {
  private readonly pending = signal(0);

  /** true while at least one request / task is running. */
  readonly loading = computed(() => this.pending() > 0);

  show() { this.pending.update(n => n + 1); }
  hide() { this.pending.update(n => Math.max(0, n - 1)); }

  /** Force-hide, e.g. after a fatal error. */
  reset() { this.pending.set(0); }

  /** Show the loader for the lifetime of an observable. */
  track<T>(source: Observable<T>): Observable<T> {
    this.show();
    return source.pipe(finalize(() => this.hide()));
  }
}
