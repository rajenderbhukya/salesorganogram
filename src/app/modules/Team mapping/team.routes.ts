import { Route } from '@angular/router';

/** Add / edit / assign happen in a right-side offcanvas on the list, so there is one screen only. */
export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./team-list/team-list').then(c => c.TeamList),
  },
];
