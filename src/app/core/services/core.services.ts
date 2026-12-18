import { inject, Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { StorageService } from './storage.service';
import { IToastInterface } from '../modals/toast';

@Injectable({
  providedIn: 'root',
})
export class CoreService {
  /** A plain Subject: a toast is shown once and is never replayed to late subscribers. */
  private showToast$ = new Subject<IToastInterface>();

  /** Stream the global `<app-toaster>` listens to. */
  showToast = this.showToast$.asObservable();

  private storageService = inject(StorageService);

  displayToast(data: IToastInterface) {
    this.showToast$.next(data);
  }

  success(message: string) { this.displayToast({ type: 'success', message }); }
  error(message: string) { this.displayToast({ type: 'error', message }); }
  warning(message: string) { this.displayToast({ type: 'warning', message }); }

  // Decode JWT payload safely
  private decodeJwt(token: string): any {
    try {
      const payload = token.split('.')[1];
      return JSON.parse(atob(payload));
    } catch {
      return null;
    }
  }

  // Save tokens
  setTokens(jwtToken: string) {
    const decoded = this.decodeJwt(jwtToken);

    const tokens = {
      accessToken: jwtToken,
      expiryTime: decoded?.exp ? decoded.exp : null,
    };

    // Save to storage
    this.storageService.set('accessToken', tokens.accessToken);
    this.storageService.set('expiryTime', tokens.expiryTime);
  }
}
