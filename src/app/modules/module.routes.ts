import { Route } from "@angular/router";
import { BaseLayout } from "../base-layout/base-layout/base-layout";

export const Routes: Route[] = [
    {
        path: '',
        component: BaseLayout,
        children: [
            {
                path: 'dashboard',
                loadChildren: () => import('./dashboard/dashboard.routes').then(m => m.Routes),
            },
            {
                path: 'geography',
                loadChildren: () => import('./Geography mapping/geography.routes').then(m => m.Routes),
            },

            {
                path: 'position',
                loadChildren: () => import('./Position mapping/position.routes').then(m => m.Routes),
            },

            {
                path: 'team',
                loadChildren: () => import('./Team mapping/team.routes').then(m => m.Routes),
            },

            {
                path: '',
                redirectTo: 'dashboard',
                pathMatch: 'full',
            },
        ]
    },

];