import { AfterViewInit, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild, viewChildren } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import Swal from 'sweetalert2';
import { SettingsService } from '../../core/services/settings.service';
import { Offcanvas } from '../../shared/components/offcanvas/offcanvas';
import { AppSelect, SelectOption } from '../../shared/components/select/select';
import { DashboardService } from '../../modules/dashboard/dashboard.service';
import { LogoutService } from '../../core/services/logout.service';

interface NavTab { label: string; path: string; icon: string; }

@Component({
  selector: 'app-header',
  imports: [RouterLink, AppSelect, Offcanvas],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header implements AfterViewInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly logoutService = inject(LogoutService);
  readonly dash = inject(DashboardService);

  /** Tabs = the routes registered in modules/module.routes.ts */
  readonly tabs: NavTab[] = [
    { label: 'Dashboard', path: '/dashboard', icon: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z' },
    { label: 'Geography', path: '/geography', icon: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
    { label: 'Position Mapping', path: '/position', icon: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5' },
    { label: 'Team Mapping', path: '/team', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  ];

  private readonly tabNav = viewChild<ElementRef<HTMLElement>>('tabNav');
  private readonly tabEls = viewChildren<ElementRef<HTMLElement>>('tabEl');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Index of the tab that matches the current route (-1 = none, e.g. 404). */
  readonly activeIdx = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return this.tabs.findIndex(t => path === t.path || path.startsWith(t.path + '/'));
  });

  /** Position of the sliding pill, measured from the real tab elements. */
  readonly slider = signal({ left: 0, width: 0, ready: false });

  constructor() {
    // move the pill whenever the route changes
    effect(() => {
      this.activeIdx();
      this.tabEls();
      queueMicrotask(() => this.measure());
    });
  }

  ngAfterViewInit(): void {
    const nav = this.tabNav()?.nativeElement;
    if (nav && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.measure());
      ro.observe(nav);
      this.destroyRef.onDestroy(() => ro.disconnect());
    }
    // web-font swaps change tab widths, re-measure once fonts are ready
    document.fonts?.ready.then(() => this.measure());
  }

  private measure(): void {
    const el = this.tabEls()[this.activeIdx()]?.nativeElement;
    if (!el) { this.slider.update(s => ({ ...s, width: 0 })); return; }
    this.slider.set({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
    // keep the active tab in view on narrow screens
    el.scrollIntoView?.({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }

  private readonly settings = inject(SettingsService);

  readonly divIcon = 'M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 13v.01M9 17v.01';
  readonly userIcon = 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
  readonly divisionOptions = computed<SelectOption[]>(() => this.dash.divisions.map(d => ({ value: d, label: d, sub: 'Sales division' })));

  readonly profileOpen = signal(false);

  /** Logged-in employee: from the login response, else from the saved session. */
  readonly emp = computed(() => {
    // employeeInfo has no mobile/email, so those come from the saved login response
    const e: any = { ...this.savedUser(), ...this.settings.employeeInfo() };
    const name = String(e?.name ?? '').trim();
    const id = String(e?.id ?? '');
    return {
      name, id,
      initial: (name || id || 'U').charAt(0).toUpperCase(),
      desg: String(e?.desg ?? ''),
      dept: String(e?.dept ?? ''),
      bu: String(e?.buName ?? ''),
      mobile: String(e?.mobile ?? ''),
      email: String(e?.email ?? ''),
    };
  });

  readonly profileRows = computed(() => {
    const e = this.emp();
    return [
      { label: 'Employee ID', value: e.id, icon: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 17a3 3 0 0 1 6 0M14 9h4M14 13h4' },
      { label: 'Designation', value: e.desg, icon: 'M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2' },
      { label: 'Department', value: e.dept, icon: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-7h6v7' },
      { label: 'Business Unit', value: e.bu, icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
      { label: 'Mobile Number', value: e.mobile, icon: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z' },
      { label: 'Professional Email', value: e.email, icon: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6' },
    ].filter(r => r.value);
  });

  /** Fallback when the app was reloaded: the saved login response (userData) uses other field names. */
  private savedUser(): Record<string, unknown> | null {
    try {
      const raw = localStorage.getItem('userData');
      if (!raw) return null;
      const u = JSON.parse(decodeURIComponent(window.atob(raw)))?.user;
      if (!u) return null;
      return {
        id: u.empID,
        name: u.name,
        desg: u.designation,
        dept: u.department,
        buName: u.division,
        mobile: u.professional_MOBILE,
        // email: u.proemail,
      };
    } catch {
      return null;
    }
  }

  /** Same confirmation as Indent Management. */
  confirmLogout() {
    Swal.fire({
      title: 'Log out now?',
      html: 'You will need to sign in again to access your dashboard.',
      icon: 'warning',
      iconColor: '#f59e0b',
      showCancelButton: true,
      confirmButtonText: 'Yes, Signing Off',
      cancelButtonText: 'Stay Here',
      reverseButtons: true,
      focusCancel: true,
      buttonsStyling: false,
      customClass: {
        popup: 'swal2-card-custom',
        title: 'swal2-title-custom',
        htmlContainer: 'swal2-text-custom',
        confirmButton: 'swal2-btn-confirm',
        cancelButton: 'swal2-btn-cancel me-2',
      },
    }).then(r => {
      if (!r.isConfirmed) return;
      this.profileOpen.set(false);
      this.logout();
    });
  }

  logout() {
    this.logoutService.clearLogoutTimer();
    this.logoutService.logout();
  }
}