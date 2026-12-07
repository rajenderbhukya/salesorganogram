import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/**
 * Allows a route only while a valid session exists.
 * Works for both login response shapes:
 *   - JWT:  accessToken + expiryTime
 *   - User: userData    + expiryTime
 */
export const sessionGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);

  let loggedIn = false;
  try {
    const expiry = Number(JSON.parse(localStorage.getItem('expiryTime') ?? 'null'));
    const hasSession = !!localStorage.getItem('accessToken') || !!localStorage.getItem('userData');
    loggedIn = hasSession && expiry > Math.floor(Date.now() / 1000);
  } catch {
    loggedIn = false;
  }

  return loggedIn
    ? true
    : router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
};
