import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { AppLayoutModule } from './layout/app.layout.module';
import { MessageServiceWrapper } from './services/message.service';
import { AuthService } from './services/auth.service';
import { LocalStorageService } from './services/local-storage.service';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';

@NgModule({
    declarations: [
        App
    ],
    imports: [
        BrowserModule,
        AppRoutingModule,
        AppLayoutModule
    ],
    providers: [
        MessageServiceWrapper,
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } }
    ],
    bootstrap: [App]
})
export class AppModule {
    constructor(
        private messageServiceWrapper: MessageServiceWrapper,
        localStorageService: LocalStorageService,
        authService: AuthService
    ) {
        const token = localStorageService.getData('jwtToken');
        if (token) {
            authService.checkToken({ token }).subscribe({
                error: () => {} // silently ignore — token expired or invalid
            });
        }
    }
}
