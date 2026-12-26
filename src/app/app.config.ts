import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled',
      }),
    ),
    { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '160ms' } },
  ],
};
