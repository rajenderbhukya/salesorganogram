import { APP_INITIALIZER, ApplicationConfig } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { readOnlyInterceptor } from './core/interceptors/read-only.intercepetors';
import { loaderInterceptor } from './core/interceptors/loader.interceptor';
import { AppInitializerService } from './core/services/app-initializer.service';
import { CoreService } from './core/services/core.services';

export function initializeAppFactory(
  appInitializer: AppInitializerService,
  router: Router,
  coreService: CoreService
) {
  return () =>
    appInitializer
      .initializeApp()
      .then((res: any) => {
        if (!res) {
          localStorage.clear();
          router.navigate(['/dashboard']);
        }
      })
      .catch((err: HttpErrorResponse) => {
        console.log('catch', err);
        coreService.displayToast({ type: 'error', message: err.message });
        if (!err.ok && err.status === 401) {
          localStorage.clear();
          router.navigate(['/dashboard']);
        }
      });
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([loaderInterceptor, readOnlyInterceptor])),
    {
      provide: APP_INITIALIZER,
      useFactory: initializeAppFactory,
      deps: [AppInitializerService, Router, CoreService],
      multi: true,
    },
  ],
};