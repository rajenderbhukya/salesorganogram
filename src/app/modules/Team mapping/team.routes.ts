import { Route } from "@angular/router";

export const Routes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./team-list/team-list').then(c => c.TeamList),
  },
  {
    path: '',
    redirectTo: 'team-list',
    pathMatch: 'full',
  },
  
]
