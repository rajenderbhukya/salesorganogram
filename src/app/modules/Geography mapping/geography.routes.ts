import { Route } from '@angular/router';

/** Add / edit now happens in a right-side offcanvas on the list, so there is one screen only. */
export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./geo-list/geo-list').then(c => c.GeoList),
  },
];
