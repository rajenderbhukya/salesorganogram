import { Route } from "@angular/router";

export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./geo-list/geo-list').then(c => c.GeoList),
  },
  {
    path: '',
    redirectTo: 'geo-list',
    pathMatch: 'full',
  },
  
]
