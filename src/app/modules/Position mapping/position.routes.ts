import { Route } from "@angular/router";

export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./position-list/position-list').then(c => c.PositionList),
  },
  {
    path: '',
    redirectTo: 'position-list',
    pathMatch: 'full',
  },
  
]
