/** Kinds of toast the app can show (rendered with SweetAlert2). */
export type ToastType = 'success' | 'error' | 'warning';

export interface IToastInterface {
  /** `'err'` is still accepted for older callers and shown as an error. */
  type: ToastType | 'err';
  message: string;
}
