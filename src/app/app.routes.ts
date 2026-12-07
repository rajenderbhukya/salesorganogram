import { Routes } from '@angular/router';
// import { loginGuard } from './core/guards/login.guard';
// import { authGuard } from './core/guards/auth-guards';
// import { PageNotFoundComponent } from './page-not-found/page-not-found.component';
// import { ServerErrorComponent } from './shared/components/server-error/server-error.component';

export const routes: Routes = [

  // Auth Module (Login / Register)
  {
    path: 'auth',
    // canActivate: [loginGuard],
    loadChildren: () => import('./auth/auth.routes').then(m => m.routes),
  },

  // Protected Application Routes
//   {
//     path: '',
//     canActivateChild: [authGuard],
//     loadChildren: () => import('./modules/module.routes').then(m => m.Routes),
//   },

  // Server Error
//   {
//     path: 'server-error',
//     component: ServerErrorComponent
//   },

//   // 404
//   {
//     path: '**',
//     component: PageNotFoundComponent
//   }

];