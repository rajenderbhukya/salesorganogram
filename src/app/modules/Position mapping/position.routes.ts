import { Route } from '@angular/router';

/** Add / edit / assign happen in a right-side offcanvas on the list, so there is one screen only. */
export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./position-list/position-list').then(c => c.PositionList),
  },
];
