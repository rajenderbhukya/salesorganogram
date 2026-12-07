import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
// import { LogoutService } from '../core/services/logout.service';

@Component({
  selector: 'app-dashboard',
  imports: [],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit {

  userData: any;
  empId: any;
  ngOnInit(): void {
    const storedUser = localStorage.getItem('userData');
    if (!storedUser) return;

    let loggedUser = decodeURIComponent(window.atob(storedUser));
    this.userData = JSON.parse(loggedUser);
    console.log('userData', this.userData);
    this.empId = this.userData?.user?.empID;
  }
}
