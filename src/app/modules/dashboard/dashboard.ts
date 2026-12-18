import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardService } from './dashboard.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, CommonModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit {
  readonly svc = inject(DashboardService);

  userData: any;
  empId: any;
  greeting = '';

  readonly stateLabel = { pending: 'Positions pending', ready: 'Positions complete', mapped: 'Team mapped' };

  ngOnInit(): void {
    this.svc.reload();

    const h = new Date().getHours();
    this.greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';

    const storedUser = localStorage.getItem('userData');
    if (!storedUser) return;

    try {
      const loggedUser = decodeURIComponent(window.atob(storedUser));
      this.userData = JSON.parse(loggedUser);
      this.empId = this.userData?.user?.empID;
    } catch {
      /* ignore malformed session data */
    }
  }
}
