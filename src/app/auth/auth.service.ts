import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { catchError, Observable, throwError, timer } from "rxjs";
import { retry } from "rxjs/operators";
import { CoreService } from "../core/services/core.services";
import { Router } from "@angular/router";
import { authUrls } from "../api.constants";

@Injectable({
  providedIn: 'root'
})

export class AuthService {

  private coreService: CoreService = inject(CoreService);
  private http: HttpClient = inject(HttpClient);
  private router: Router = inject(Router);

  private handleError = (error: HttpErrorResponse): Observable<never> => {

    console.error('API Error:', error);

    // 1) Network / connection failure (e.g. net::ERR_SOCKET_NOT_CONNECTED).
    //    The server never answered, so this is NOT a real 500.
    //    Retries already happened in Login(); show a message, don't redirect.
    if (error.status === 0) {
      const msg = 'Network issue. Please check your connection and try again.';
      this.coreService.displayToast({ type: 'error', message: msg });
      return throwError(() => msg);
    }

    // 2) Genuine server error -> error page
    if (error.status >= 500) {
      this.router.navigate(['/server-error']);
      return throwError(() => 'Server error');
    }

    // 3) Backend error response (4xx etc.)
    let errorMessage = '';

    if (typeof error.error === 'string' && error.error) {
      errorMessage = error.error;
    } else if (error.error?.message) {
      errorMessage = error.error.message;
    } else if (error.message) {
      errorMessage = error.message;
    }

    this.coreService.displayToast({
      type: 'error',
      message: errorMessage || 'Something went wrong'
    });

    return throwError(() => errorMessage);
  };

  Login(data: any = {}): Observable<any> {
    return this.http.post<any>(`${authUrls.login}`, data).pipe(
      // Retry ONLY when the request never reached the server (status 0).
      // Real 4xx/5xx errors are passed straight to handleError, not retried.
      retry({
        count: 2,
        delay: (error: HttpErrorResponse, retryCount: number) =>
          error.status === 0 ? timer(400 * retryCount) : throwError(() => error),
      }),
      catchError(this.handleError),
    );
  }

  loginPro(data: any = {}): Observable<any> {
    return this.http.post<any>(`${authUrls.loginPro}`, data).pipe(
      // Retry ONLY when the request never reached the server (status 0).
      // Real 4xx/5xx errors are passed straight to handleError, not retried.
      retry({
        count: 2,
        delay: (error: HttpErrorResponse, retryCount: number) =>
          error.status === 0 ? timer(400 * retryCount) : throwError(() => error),
      }),
      catchError(this.handleError),
    );
  }

}
