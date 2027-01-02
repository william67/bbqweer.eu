import { ApplicationConfig, inject, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { routes } from './app.routes';
import { AuthService } from './services/auth.service';
import { LocalStorageService } from './services/local-storage.service';
import { MessageServiceWrapper } from './services/message.service';

export const appConfig: ApplicationConfig = {
    providers: [
        provideZoneChangeDetection(),
        provideRouter(routes, withHashLocation()),
        provideHttpClient(),
        MessageServiceWrapper,
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } },
        // check a stored login at start; nothing is returned, so the app does not wait for it
        provideAppInitializer(() => {
            const token = inject(LocalStorageService).getData('jwtToken');
            if (token) {
                inject(AuthService).checkToken({ token }).subscribe({
                    error: () => {} // silently ignore — token expired or invalid
                });
            }
        })
    ]
};
