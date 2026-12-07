// import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
// import { provideRouter } from '@angular/router';

// import { routes } from './app.routes';

// export const appConfig: ApplicationConfig = {
//   providers: [
//     provideBrowserGlobalErrorListeners(),
//     provideRouter(routes)
//   ]
// };

// import { APP_INITIALIZER, ApplicationConfig, inject, provideZoneChangeDetection } from '@angular/core';
// import { provideRouter, Router } from '@angular/router';
// import { routes } from './app.routes';
// import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
// import { readOnlyInterceptor } from './core/interceptors/read-only.intercepetors';
// import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
// import { AppInitializerService } from './core/services/app-initializer.service';
// import { loaderInterceptor } from './core/interceptors/loader.interceptor';
// import { CoreService } from './core/services/core.services';

// export function initializeAppFactory(
//   appInitializer: AppInitializerService,
//   router: Router,
//   coreService: CoreService
// ) {
//   return () =>
//     appInitializer.initializeApp()
//       .then((res: any) => {
//         if (!res) {
//           if (typeof window !== 'undefined') {
//             localStorage.clear();
//           }
//           router.navigate(['/dashboard']);
//         }
//       })
//       .catch((err: HttpErrorResponse) => {
//         console.error(err);

//         coreService.displayToast({
//           type: 'err',
//           message: err.message,
//         });

//         if (err.status === 401) {
//           if (typeof window !== 'undefined') {
//             localStorage.clear();
//           }
//           router.navigate(['/auth']);
//         }
//       });
// }

// export const appConfig: ApplicationConfig = {
//   providers: [
//     provideZoneChangeDetection({ eventCoalescing: true }),
//     provideRouter(routes),
//     provideAnimationsAsync(),
//     provideHttpClient(withInterceptors([loaderInterceptor, readOnlyInterceptor])),
//     {
//       provide: APP_INITIALIZER,
//       useFactory: initializeAppFactory,
//       deps: [AppInitializerService],
//       multi: true,
//     },
//   ]
// };





import { APP_INITIALIZER, ApplicationConfig, inject, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { routes } from './app.routes';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { readOnlyInterceptor } from './core/interceptors/read-only.intercepetors';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { AppInitializerService } from './core/services/app-initializer.service';
import { loaderInterceptor } from './core/interceptors/loader.interceptor';
import { CoreService } from './core/services/core.services';

export function initializeAppFactory(
  appInitializer: AppInitializerService,
  router: Router,
  coreService: CoreService
) {
  // const router = inject(Router);
  // const coreService = inject(CoreService);
  return () => {
    return appInitializer.initializeApp()  // <-- return the promise
      .then((res: any) => {
        if (!res) {
          localStorage.clear();
          router.navigate(['/dashboard']);
        }
      })
      .catch((err: HttpErrorResponse) => {
        console.log('catch', err);
        coreService.displayToast({
          type: 'err',
          message: err.message,
        });
        if (!err.ok && err.status === 401) {
          localStorage.clear();
          router.navigate(['/auth']);
        }
      });
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    provideHttpClient(withInterceptors([loaderInterceptor, readOnlyInterceptor])),
    {
      provide: APP_INITIALIZER,
      useFactory: initializeAppFactory,
      deps: [AppInitializerService],
      multi: true
    },
  ]
};


