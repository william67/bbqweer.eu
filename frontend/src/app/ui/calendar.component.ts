import { MatIcon } from '@angular/material/icon';
import { AfterViewInit, Component, ElementRef, OnInit, computed, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { addDays, addMonths, day, sameDay, startOfDay } from './date.util';

const MONTHS = ['Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni', 'Juli', 'Augustus', 'September', 'Oktober', 'November', 'December'];
const YEARS_PER_PAGE = 24;

// Month calendar, week from Monday; month and year in the header open a list to jump further
@Component({
    selector: 'app-calendar',
    standalone: true,
    imports: [MatIcon],
    template: `
        <div class="head">
            <button type="button" class="nav" aria-label="Vorige" [disabled]="!canStep(-1)" (click)="step(-1)"><mat-icon>chevron_left</mat-icon></button>
            <span class="title">
                @if (view() === 'years') {
                    <span>{{ years()[0] }} – {{ years()[years().length - 1] }}</span>
                } @else {
                    @if (view() === 'days') { <button type="button" (click)="view.set('months')">{{ monthName() }}</button> }
                    <button type="button" (click)="view.set('years')">{{ shown().getFullYear() }}</button>
                }
            </span>
            <button type="button" class="nav" aria-label="Volgende" [disabled]="!canStep(1)" (click)="step(1)"><mat-icon>chevron_right</mat-icon></button>
        </div>

        @switch (view()) {
            @case ('days') {
                <div class="days" role="grid" (keydown)="key($event)">
                    @for (name of weekdays; track name) { <span class="weekday">{{ name }}</span> }
                    @for (d of days(); track d.getTime()) {
                        <button type="button" class="cell" [class.other]="d.getMonth() !== shown().getMonth()"
                                [class.today]="isToday(d)" [class.selected]="isSelected(d)"
                                [attr.aria-disabled]="!usable()(d)" [attr.aria-pressed]="isSelected(d)"
                                [attr.tabindex]="isFocus(d) ? 0 : -1" (click)="pick(d)">{{ d.getDate() }}</button>
                    }
                </div>
            }
            @case ('months') {
                <div class="list months">
                    @for (name of months; track name; let i = $index) {
                        <button type="button" [class.selected]="i === shown().getMonth()" [disabled]="!monthInRange(i)" (click)="chooseMonth(i)">{{ name.slice(0, 3) }}</button>
                    }
                </div>
            }
            @case ('years') {
                <div class="list years">
                    @for (y of years(); track y) {
                        <button type="button" [class.selected]="y === shown().getFullYear()" [disabled]="!yearInRange(y)" (click)="chooseYear(y)">{{ y }}</button>
                    }
                </div>
            }
        }`,
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './calendar.component.scss',
})
export class CalendarComponent implements OnInit, AfterViewInit {
    value  = input<Date | null>(null);
    usable = input.required<(date: Date) => boolean>();
    min    = input<Date | null>(null);
    max    = input<Date | null>(null);
    picked = output<Date>();

    readonly months = MONTHS;
    readonly weekdays = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

    view  = signal<'days' | 'months' | 'years'>('days');
    focus = signal(startOfDay(new Date()));         // the day the keyboard is on; decides the month shown
    shown = this.focus.asReadonly();

    private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    monthName = computed(() => MONTHS[this.shown().getMonth()]);

    // Whole weeks around the month, so the days of the neighbouring months show too
    days = computed(() => {
        const first = day(this.shown().getFullYear(), this.shown().getMonth(), 1);
        const last = day(first.getFullYear(), first.getMonth() + 1, 0);
        const start = addDays(first, -((first.getDay() + 6) % 7));
        const weeks = Math.ceil((((first.getDay() + 6) % 7) + last.getDate()) / 7);
        return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
    });

    years = computed(() => {
        const first = Math.floor(this.shown().getFullYear() / YEARS_PER_PAGE) * YEARS_PER_PAGE;
        return Array.from({ length: YEARS_PER_PAGE }, (_, i) => first + i);
    });

    ngOnInit() {
        const max = this.max(), min = this.min();
        let start = startOfDay(this.value() ?? new Date());
        if (max && start > max) start = startOfDay(max);
        if (min && start < min) start = startOfDay(min);
        this.focus.set(start);
    }

    ngAfterViewInit() { this.focusDay(); }

    isToday(d: Date)    { return sameDay(d, new Date()); }
    isSelected(d: Date) { return sameDay(d, this.value()); }
    isFocus(d: Date)    { return sameDay(d, this.focus()); }

    pick(d: Date) {
        if (this.usable()(d)) this.picked.emit(d);
    }

    // Arrows in the header: a month, a year or a page of years
    step(direction: 1 | -1) {
        const months = { days: 1, months: 12, years: 12 * YEARS_PER_PAGE }[this.view()];
        this.focus.set(addMonths(this.focus(), direction * months));
    }

    canStep(direction: 1 | -1): boolean {
        const y = this.shown().getFullYear();
        const limit = direction < 0 ? this.min() : this.max();
        if (!limit) return true;
        const edge = this.view() === 'days'   ? day(y, this.shown().getMonth() + (direction < 0 ? 0 : 1), direction < 0 ? 0 : 1)
                   : this.view() === 'months' ? day(y + direction, direction < 0 ? 11 : 0, direction < 0 ? 31 : 1)
                   : direction < 0            ? day(this.years()[0] - 1, 11, 31)
                   :                            day(this.years()[YEARS_PER_PAGE - 1] + 1, 0, 1);
        return direction < 0 ? edge >= startOfDay(limit) : edge <= startOfDay(limit);
    }

    monthInRange(month: number): boolean {
        const y = this.shown().getFullYear(), min = this.min(), max = this.max();
        return (!min || day(y, month + 1, 0) >= startOfDay(min)) && (!max || day(y, month, 1) <= max);
    }

    yearInRange(year: number): boolean {
        const min = this.min(), max = this.max();
        return (!min || year >= min.getFullYear()) && (!max || year <= max.getFullYear());
    }

    chooseMonth(month: number) {
        this.focus.set(addMonths(this.focus(), month - this.focus().getMonth()));
        this.view.set('days');
        this.focusDay();
    }

    chooseYear(year: number) {
        this.focus.set(addMonths(this.focus(), 12 * (year - this.focus().getFullYear())));
        this.view.set('months');
    }

    key(event: KeyboardEvent) {
        const moves: Record<string, () => Date> = {
            ArrowLeft:  () => addDays(this.focus(), -1),
            ArrowRight: () => addDays(this.focus(), 1),
            ArrowUp:    () => addDays(this.focus(), -7),
            ArrowDown:  () => addDays(this.focus(), 7),
            PageUp:     () => addMonths(this.focus(), -1),
            PageDown:   () => addMonths(this.focus(), 1),
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        this.focus.set(move());
        this.focusDay();
    }

    private focusDay() {
        setTimeout(() => this.host.querySelector<HTMLElement>('.cell[tabindex="0"]')?.focus());
    }
}
