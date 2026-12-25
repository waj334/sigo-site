import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '160ms' } },
  ],
};
