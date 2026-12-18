/**
 * Result of a failed save.
 * - `field` is the form control the message belongs to (shown under that field),
 *   or `'form'` for a problem that is not tied to one field (shown as a toast).
 * - `row` is set for repeating rows (bulk HQ add).
 * - `warn` shows a `'form'` error as a warning toast instead of an error toast.
 */
export interface FieldError {
  field: string;
  message: string;
  row?: number;
  warn?: boolean;
}
