import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Text box that accepts digits only (no e, +, -, . or letters). Value is a number, or null when blank. */
@Directive({
  selector: 'input[appDigits]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DigitsInput), multi: true }],
  host: { '(input)': 'onInput()', '(blur)': 'onTouched()' },
})
export class DigitsInput implements ControlValueAccessor {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (v: number | null) => void = () => {};
  onTouched: () => void = () => {};

  onInput() {
    const digits = this.el.value.replace(/\D/g, '');
    this.el.value = digits;
    this.onChange(digits === '' ? null : Number(digits));
  }

  writeValue(v: number | null) { this.el.value = v == null ? '' : String(v); }
  registerOnChange(fn: (v: number | null) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(off: boolean) { this.el.disabled = off; }
}
