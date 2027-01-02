import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MessageServiceWrapper } from 'src/app/services/message.service';

// Button for a location picker. The browser only asks for the position after a click, never at start-up.
@Component({
    selector: 'app-current-location',
    imports: [MatButton, MatIcon],
    template: `
        <button matButton="filled" type="button" class="btn-secondary" [disabled]="locating()" (click)="locate()">
            @if (locating()) { <mat-icon class="spin">progress_activity</mat-icon> } @else { <mat-icon>my_location</mat-icon> }
            Huidige locatie ophalen
        </button>
    `,
})
export class CurrentLocationComponent {
    private messages = inject(MessageServiceWrapper);

    readonly located = output<{ lat: number; lng: number }>();
    readonly locating = signal(false);
    private closed = false;

    constructor() {
        // the dialog can be closed while the browser is still looking
        inject(DestroyRef).onDestroy(() => this.closed = true);
    }

    locate() {
        const failed = () => {
            this.locating.set(false);
            this.messages.showMessage('error', 'Locatie niet opgehaald', 'Sta het delen van je locatie toe, of kies de plaats op de kaart.');
        };
        if (!navigator.geolocation) { failed(); return; }
        this.locating.set(true);
        navigator.geolocation.getCurrentPosition(
            pos => {
                if (this.closed) return;
                this.locating.set(false);
                this.located.emit({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            },
            () => { if (!this.closed) failed(); },
            { timeout: 10000, maximumAge: 600000 }
        );
    }
}
