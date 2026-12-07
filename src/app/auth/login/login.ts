import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { IAuthResponse } from '../../core/modals/tokent';
import { CoreService } from '../../core/services/core.services';
import { SettingsService } from '../../core/services/settings.service';
import { AuthService } from '../auth.service';

const DEFAULT_HOME = '/dashboard';
const REMEMBER_KEY = 'hb_remember_user';
const SESSION_SECONDS = 1800;

/** Field must not contain whitespace. */
const cannotContainSpace = (control: AbstractControl): ValidationErrors | null =>
  /\s/.test(control.value ?? '') ? { cannotContainSpace: true } : null;

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly coreService = inject(CoreService);
  private readonly settingsService = inject(SettingsService);

  // The app is zoneless, so anything changed after an async call lives in a signal.
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal(false);
  readonly capsOn = signal(false);

  readonly loginForm = this.fb.nonNullable.group({
    userName: ['', [Validators.required, Validators.minLength(5), Validators.pattern(/^[0-9]*$/)]],
    password: ['', [Validators.required, Validators.minLength(6), cannotContainSpace]],
    rememberMe: [true],
  });

  get f() { return this.loginForm.controls; }

  ngOnInit(): void {
    // Pre-fill the Employee ID if "Remember me" was ticked last time (ID only, never the password).
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) this.loginForm.patchValue({ userName: saved });
    } catch { /* storage unavailable */ }
  }

  private get returnUrl(): string {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl');
    // Only in-app paths are allowed (blocks open-redirects such as //evil.com).
    return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : DEFAULT_HOME;
  }

  digitsOnly(event: Event): void {
    const el = event.target as HTMLInputElement;
    const cleaned = el.value.replace(/\D/g, '');
    if (cleaned !== el.value) {
      el.value = cleaned;
      this.f.userName.setValue(cleaned);
    }
  }

  /** Response shape A: { jwtToken, employeeAccess } */
  private storeJwtSession(res: IAuthResponse): void {
    this.coreService.setTokens(res.jwtToken);
    if (res.employeeAccess) {
      localStorage.setItem('employeeAccess', JSON.stringify(res.employeeAccess));
      this.settingsService.setEmployeeAccess(res.employeeAccess);
    }
  }

  /**
   * Response shape B (old iConnect API): { status: 1, user: {...}, isRegular }.
   * Saved under the same keys and encoding as the old app: base64(encodeURIComponent(value)).
   */
  private storeUserSession(res: any): void {
    const enc = (v: unknown) =>
      window.btoa(encodeURIComponent(typeof v === 'string' ? v : JSON.stringify(v ?? '')));

    localStorage.setItem('userData', enc(res));
    localStorage.setItem('isRegular', enc(String(res.isRegular)));
    localStorage.setItem('sublocation', enc(res.user?.sublocation ?? ''));
    if (res.user?.todaydate) localStorage.setItem('currentDate', enc(String(res.user.todaydate)));

    // 30-minute session, same as the old app (saveUserSession(res, 1800))
    localStorage.setItem('expiryTime', String(Math.floor(Date.now() / 1000) + SESSION_SECONDS));
  }

  /** Same values the old app sent via ngx-device-detector: 'desktop' | 'mobile' | 'tablet'. */
  private getDeviceType(): 'desktop' | 'mobile' | 'tablet' {
    const ua = navigator.userAgent;
    if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'tablet';
    if (/Mobi|iPhone|iPod|Android|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return 'mobile';
    return 'desktop';
  }

  checkCaps(event: KeyboardEvent): void {
    this.capsOn.set(event.getModifierState?.('CapsLock') ?? false);
  }

  login(): void {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid || this.isLoading()) return;

    const { userName, password, rememberMe } = this.loginForm.getRawValue();
    this.errorMessage.set(null);
    this.isLoading.set(true);

    // Remove any old session first, so a stale Bearer token is not attached to the login request.
    ['accessToken', 'expiryTime', 'userData', 'employeeAccess'].forEach((k) => localStorage.removeItem(k));

    this.authService
      .Login({ userName, password, application: this.getDeviceType() })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res: any) => {
          // ---- Failure responses (HTTP 200 but login rejected) ----
          if (res?.status === 0) {
            this.errorMessage.set('Invalid credentials. Please try again.');
            return;
          }

          const isJwtResponse = !!res?.jwtToken;                       // { jwtToken, employeeAccess }
          const isUserResponse = res?.status === 1 || res?.isRegular === false; // { status: 1, user, isRegular }

          if (!isJwtResponse && !isUserResponse) {
            console.warn('Unrecognised login response:', res);
            this.errorMessage.set('Unexpected response from the server. Please contact support.');
            return;
          }

          try {
            if (rememberMe) localStorage.setItem(REMEMBER_KEY, userName);
            else localStorage.removeItem(REMEMBER_KEY);
          } catch { /* ignore */ }

          if (isJwtResponse) {
            this.storeJwtSession(res as IAuthResponse);
          } else {
            this.storeUserSession(res);
          }

          this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
        },
        // AuthService.handleError already converts the failure into a message string
        error: (err: unknown) => {
          this.errorMessage.set(
            typeof err === 'string' && err ? err : 'Something went wrong. Please try again.',
          );
        },
      });
  }
}
