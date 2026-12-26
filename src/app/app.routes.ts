import { Routes, UrlMatchResult, UrlSegment } from '@angular/router';
import { HomePage } from './pages/home/home';

export function examplesMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length === 0 || segments[0].path !== 'examples') {
    return null;
  }
  const exampleId = segments
    .slice(1)
    .map((s) => s.path)
    .join('/');
  return {
    consumed: segments,
    posParams: exampleId ? { id: new UrlSegment(exampleId, {}) } : {},
  };
}

export const routes: Routes = [
  { path: '', component: HomePage, pathMatch: 'full' },
  { path: 'docs', redirectTo: 'docs/index', pathMatch: 'full' },
  {
    path: 'docs/:slug',
    loadComponent: () => import('./pages/docs/docs').then((m) => m.DocsPage),
  },
  {
    matcher: examplesMatcher,
    loadComponent: () => import('./pages/examples/examples').then((m) => m.ExamplesPage),
  },
  { path: '**', redirectTo: '' },
];
