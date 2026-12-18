import { DestroyRef, ElementRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormGroup, ValidationErrors } from '@angular/forms';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';

/** `required` that also rejects whitespace-only text. */
export function notBlank(c: AbstractControl): ValidationErrors | null {
  return String(c.value ?? '').trim() ? null : { required: true };
}

/** Letters, numbers, space, `-` and `_` (codes are saved in capitals with `_` for spaces). */
export const CODE_PATTERN = /^[A-Za-z0-9 _-]+$/;
export const CODE_PATTERN_MSG = 'Use letters, numbers, space, - or _ only';

/** Errors returned by the service (duplicate code, limit reached…), keyed by field. */
export class ServerErrors {
  private readonly map = signal<Record<string, string>>({});

  get(field: string): string { return this.map()[field] ?? ''; }

  set(field: string, message: string) { this.map.update(m => ({ ...m, [field]: message })); }

  clear(field?: string) {
    if (field === undefined) { this.map.set({}); return; }
    if (this.map()[field]) this.map.update(({ [field]: _gone, ...rest }) => rest);
  }
}

/** Remove a field's server error as soon as the user edits that field. */
export function clearOnEdit(form: FormGroup, server: ServerErrors, ref: DestroyRef) {
  Object.keys(form.controls).forEach(name =>
    form.controls[name].valueChanges.pipe(takeUntilDestroyed(ref)).subscribe(() => server.clear(name)));
}

/** Move focus to the first field that is showing an error. */
export function focusFirstInvalid(host: HTMLElement) {
  setTimeout(() => host.querySelector<HTMLElement>('.oc-field.is-invalid :is(input, select, textarea)')?.focus(), 0);
}

/**
 * Show a failed save: field errors appear under the field, anything else becomes a toast.
 * Pass the row-aware key yourself for repeating rows (`code` → `0.code`).
 */
export function reportError(err: FieldError, server: ServerErrors, core: CoreService, host: ElementRef<HTMLElement>,
                            key: string = err.field) {
  if (err.field === 'form') {
    core.displayToast({ type: err.warn ? 'warning' : 'error', message: err.message });
    return;
  }
  server.set(key, err.message);
  focusFirstInvalid(host.nativeElement);
}
