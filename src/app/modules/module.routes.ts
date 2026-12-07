import { Route } from "@angular/router";

export const Routes: Route[] = [
    {
        path: 'dashboard',
        loadChildren: () => import('./dashboard/dashboard.routes').then(m => m.Routes),
    },
    //   {
    //     path: 'initiator',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'initiator' }
    //   },
    //   {
    //     path: 'manager',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'manager' }
    //   },
    //   {
    //     path: 'purchase',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'purchase' }
    //   },
    //   {
    //     path: 'purchasehead',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'purchasehead' }
    //   },
    //   {
    //     path: 'hod',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'hod' }
    //   },
    //   {
    //     path: 'md',
    //     loadChildren: () => import('./indent-workflow/indent.routes').then(m => m.Routes),
    //     data: { module: 'md' }
    //   },
    //   {
    //     path: 'userguide',
    //     loadComponent: () => import('./userguide/userguide.component').then(c => c.UserguideComponent)
    //   },
    {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
    },
];