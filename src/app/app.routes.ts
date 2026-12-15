
import { Routes } from '@angular/router';
import { sessionGuard } from './core/guards/session.guard';
import { ServerError } from './shared/components/server-error/server-error';
import { PageNotFound } from './shared/components/page-not-found/page-not-found';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

  // Public: login
  {
    path: 'auth',
    loadChildren: () => import('./auth/auth.routes').then(m => m.routes),
  },

  // Protected: needs a valid session, otherwise goes to /auth/login
  {
    path: 'dashboard',
    canActivate: [sessionGuard],
    loadChildren: () => import('./modules/dashboard/dashboard.routes').then(m => m.Routes),
  },

   {
    path: 'geo-list',
    canActivate: [sessionGuard],
    loadChildren: () => import('./modules/Geography mapping/geography.routes').then(m => m.Routes),
  },

  {
    path: 'position-list',
    canActivate: [sessionGuard],
    loadChildren: () => import('./modules/Position mapping/position.routes').then(m => m.Routes),
  },

  {
    path: 'team-list',
    canActivate: [sessionGuard],
    loadChildren: () => import('./modules/Team mapping/team.routes').then(m => m.Routes),
  },

 
  {
    path: 'server-error',
    component: ServerError
  },

  // 404
  {
    path: '**',
    component: PageNotFound
  }
];
