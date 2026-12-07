import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Field must not contain any whitespace. */
export const cannotContainSpace: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  /\s/.test(control.value ?? '') ? { cannotContainSpace: true } : null;

/** Needs at least one letter, one number and one special character. */
export const strongPassword: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: string = control.value ?? '';
  if (!value) return null;
  return /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d\s]).+$/.test(value) ? null : { weakPassword: true };
};

/** Group validator: marks `confirmKey` with { mismatch: true } when values differ. */
export function passwordsMatch(passwordKey: string, confirmKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const password = group.get(passwordKey);
    const confirm = group.get(confirmKey);
    if (!password || !confirm) return null;
    return password.value === confirm.value ? null : { mismatch: true };
  };
}
