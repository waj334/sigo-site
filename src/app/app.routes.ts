import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', component: HomePage, pathMatch: 'full' },
  { path: 'docs', redirectTo: 'docs/index', pathMatch: 'full' },
  {
    path: 'docs/:slug',
    loadComponent: () => import('./pages/docs/docs').then((m) => m.DocsPage),
  },
  { path: '**', redirectTo: '' },
];
