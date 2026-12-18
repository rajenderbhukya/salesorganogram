import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { AbstractControl } from '@angular/forms';

/**
 * Label + control + inline error for offcanvas forms.
 *
 *   <app-oc-field label="Code" for="gp-code" required [control]="form.controls.code" [submitted]="submitted()" [error]="server.get('code')">
 *     <input id="gp-code" class="oc-input" formControlName="code" />
 *   </app-oc-field>
 *
 * Shows the message under the field and turns the border red when the control is invalid
 * (after the user touched / edited it or tried to submit) or when `error` has text.
 */
@Component({
  selector: 'app-oc-field',
  templateUrl: './oc-field.html',
  host: { style: 'display:block;min-width:0' },
  // Default change detection on purpose: control state changes (touched / invalid) are only seen by checking this view.
  changeDetection: ChangeDetectionStrategy.Default,
})
export class OcField {
  readonly label = input('');
  /** id of the projected input, for the label. */
  readonly for = input('');
  /** SVG path (24×24) drawn before the label. */
  readonly icon = input('');
  readonly required = input(false, { transform: booleanAttribute });
  readonly hint = input('');
  readonly control = input<AbstractControl | null>(null);
  readonly submitted = input(false);
  /** Extra error text (from the service, or for a field that is not a form control). */
  readonly error = input('');
  /** Message for a `pattern` error. */
  readonly patternMessage = input('');

  message(): string {
    if (this.error()) return this.error();
    const c = this.control();
    if (!c?.errors || !(c.touched || c.dirty || this.submitted())) return '';

    const e = c.errors;
    const name = this.label() || 'This field';
    if (e['required']) return `${name} is required`;
    if (e['min']) return `${name} cannot be negative`;
    if (e['pattern']) return this.patternMessage() || `${name} has invalid characters`;
    if (e['maxlength']) return `${name} is too long`;
    return `${name} is invalid`;
  }
}
