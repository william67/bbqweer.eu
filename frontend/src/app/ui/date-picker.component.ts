import { MatIcon } from '@angular/material/icon';
import { OverlayModule, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, ElementRef, booleanAttribute, input, model, signal, ChangeDetectionStrategy, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { CalendarComponent } from './calendar.component';
import { formatDate, parseDate, startOfDay } from './date.util';

// Below the field and left aligned; above or right aligned when there is no room
const POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top',    offsetY: 4 },
    { originX: 'start', originY: 'top',    overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
    { originX: 'end',   originY: 'bottom', overlayX: 'end',   overlayY: 'top',    offsetY: 4 },
    { originX: 'end',   originY: 'top',    overlayX: 'end',   overlayY: 'bottom', offsetY: -4 },
];

// Date field (dd-mm-yyyy) with calendar. [value] / (valueChange) only report what the user chose
@Component({
    selector: 'app-date-picker',
    standalone: true,
    imports: [MatIcon, CalendarComponent, MatButtonModule, MatInputModule, OverlayModule],
    changeDetection: ChangeDetectionStrategy.Eager,
    template: `
        <mat-form-field cdkOverlayOrigin #origin="cdkOverlayOrigin">
            <input #field matInput autocomplete="off" [value]="text()" [readonly]="readonly()" [placeholder]="placeholder()"
                   (click)="readonly() && open.set(true)" (change)="typed()" />
            @if (clearable() && value()) {
              <button matIconSuffix matButton type="button" class="btn-secondary btn-sm btn-icon" aria-label="Wissen" (click)="value.set(null)"><mat-icon>close</mat-icon></button>
            }
            <button matIconSuffix matButton type="button" class="btn-secondary btn-sm btn-icon" aria-label="Kalender openen" (click)="open.set(!open())"><mat-icon>calendar_month</mat-icon></button>
        </mat-form-field>

        <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="origin" [cdkConnectedOverlayOpen]="open()"
                     [cdkConnectedOverlayPositions]="positions" [cdkConnectedOverlayPush]="true" [cdkConnectedOverlayHasBackdrop]="true"
                     cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop" (backdropClick)="close()" (detach)="open.set(false)"
                     (overlayKeydown)="escape($event)">
            <app-calendar [value]="value()" [min]="min()" [max]="max()" [usable]="usable" (picked)="pick($event)"></app-calendar>
        </ng-template>`,
})
export class DatePickerComponent {
    value       = model<Date | null>(null);
    min         = input<Date | null>(null);
    max         = input<Date | null>(null);
    filter      = input<(date: Date) => boolean>(() => true);
    placeholder = input('');
    readonly    = input(false, { transform: booleanAttribute });
    clearable   = input(false, { transform: booleanAttribute });

    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

    readonly positions = POSITIONS;
    open = signal(false);

    text() { return formatDate(this.value()); }

    readonly usable = (date: Date): boolean => {
        const min = this.min(), max = this.max();
        const d = startOfDay(date);
        return (!min || d >= startOfDay(min)) && (!max || d <= startOfDay(max)) && this.filter()(d);
    };

    pick(date: Date) {
        this.value.set(date);
        this.close();
    }

    close() {
        this.open.set(false);
        this.field().nativeElement.focus();
    }

    // Escape closes only the calendar, not a dialog around the field
    escape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.preventDefault();
        this.close();
    }

    // A typed date that cannot be used is put back to the previous one
    typed() {
        const field = this.field().nativeElement;
        const date = parseDate(field.value);
        if (date && this.usable(date)) this.value.set(date);
        else if (!field.value.trim() && this.clearable()) this.value.set(null);
        else field.value = this.text();
    }
}
