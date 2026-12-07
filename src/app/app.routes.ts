// import { Routes } from '@angular/router';
// import { loginGuard } from './core/guards/login.guard';
// import { authGuard } from './core/guards/auth-guards';

// export const routes: Routes = [
//   { 
//     path: '', 
//     redirectTo: 'auth/login', 
//     pathMatch: 'full' 
//   },

//   {
//     path: 'auth',
//     // canActivate: [loginGuard],
//     loadChildren: () => import('./auth/auth.routes').then(m => m.routes),
//   },


//   // Protected Application Routes
//   {
//     path: '',
//     // canActivateChild: [authGuard],
//     loadChildren: () => import('./modules/module.routes').then(m => m.Routes),
//   },

//   { 
//     path: '**', 
//     redirectTo: 'auth/login' 
//   },
// ];

import { Routes } from '@angular/router';
import { sessionGuard } from './core/guards/session.guard';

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
    loadComponent: () => import('./modules/dashboard/dashboard').then(m => m.Dashboard),
  },

  { path: '**', redirectTo: 'dashboard' },
];
