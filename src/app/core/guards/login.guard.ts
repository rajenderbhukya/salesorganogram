

// import { inject } from "@angular/core";
// import { CanActivateFn, Router } from "@angular/router";
// import { StorageService } from "../services/storage.service";

// export const loginGuard: CanActivateFn = (route, state) => {

//   const router = inject(Router);
//   const storage = inject(StorageService);

//   const accessToken = storage.get<string>('accessToken');
//   const expiryTime = storage.get<number>('expiryTime');

//   const now = Math.floor(Date.now() / 1000);

//   const empId = route.paramMap.get('empId');
//   const pwd = route.paramMap.get('pwd');

//   // ✅ Allow login page if SSO params exist
//   if (empId && pwd) {
//     storage.removeTokens();
//     return true;
//   }

//   // If already logged in → go to dashboard
//   if (accessToken && expiryTime && expiryTime > now) {
//     return router.createUrlTree(['/']);
//   }

//   return true;
// };

import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { StorageService } from "../services/storage.service";

export const loginGuard: CanActivateFn = (route, state) => {

  const router = inject(Router);
  const storage = inject(StorageService);

  const accessToken = storage.get<string>('accessToken');
  const expiryTime = storage.get<number>('expiryTime');

  const now = Math.floor(Date.now() / 1000);

  // ✅ SSO / auto-login params arrive as QUERY params (?username=...&password=...&authcode=...),
  // not path params — read them off queryParamMap, not paramMap.
  const encodedUsername = route.queryParamMap.get('username');
  const encodedPassword = route.queryParamMap.get('password');
  const authcode = route.queryParamMap.get('authcode');

  if (encodedUsername && encodedPassword && authcode) {
    // Verify authcode before trusting it — mirrors navToVendor() / LoginComponent.
    const expectedAuthcode = btoa(encodedUsername + encodedPassword);

    if (authcode === expectedAuthcode) {
      // Valid SSO link — clear out whichever user is currently signed in
      // so LoginComponent can log in fresh as the URL's user.
      storage.removeTokens();
      return true;
    }
    // Invalid/tampered authcode — ignore it and fall through to normal check below.
  }

  // If already logged in (and no valid SSO params overrode it) → go to dashboard
  if (accessToken && expiryTime && expiryTime > now) {
    return router.createUrlTree(['/']);
  }

  return true;
};