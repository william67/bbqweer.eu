import { MatIcon } from '@angular/material/icon';
import { CdkOverlayOrigin, ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, TemplateRef, booleanAttribute, contentChild, forwardRef, inject, input, output, viewChild, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

const POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top',    offsetY: 2 },
    { originX: 'start', originY: 'top',    overlayX: 'start', overlayY: 'bottom', offsetY: -2 },
    { originX: 'end',   originY: 'bottom', overlayX: 'end',   overlayY: 'top',    offsetY: 2 },
    { originX: 'end',   originY: 'top',    overlayX: 'end',   overlayY: 'bottom', offsetY: -2 },
];

// Drop-down list with optional search and clear. Use with [(ngModel)]; (changed) gives the value the user chose.
// <ng-template #item let-o> and <ng-template #selectedItem let-o> replace the plain label.
@Component({
    selector: 'app-select',
    standalone: true,
    imports: [MatIcon, NgTemplateOutlet, OverlayModule],
    templateUrl: './select.component.html',
    styleUrls: ['./select.component.scss'],
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true }],
})
export class SelectComponent implements ControlValueAccessor {
    options     = input<readonly any[] | null | undefined>([]);
    optionLabel = input('label');
    optionValue = input('value');
    placeholder = input('');
    filter      = input(false, { transform: booleanAttribute });
    clearable   = input(false, { transform: booleanAttribute });

    changed = output<any>();

    itemTemplate     = contentChild<TemplateRef<unknown>>('item');
    selectedTemplate = contentChild<TemplateRef<unknown>>('selectedItem');

    private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
    private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
    private readonly list = viewChild<ElementRef<HTMLElement>>('list');

    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    readonly positions = POSITIONS;
    readonly value = signal<any>(null);
    readonly disabled = signal(false);
    readonly open = signal(false);
    readonly query = signal('');
    readonly active = signal(0);
    readonly width = signal(0);

    private onChange: (value: any) => void = () => {};
    private onTouched: () => void = () => {};

    get selected(): any {
        return (this.options() ?? []).find(o => o[this.optionValue()] === this.value()) ?? null;
    }

    get shown(): readonly any[] {
        const options = this.options() ?? [];
        const query = this.query().trim().toLowerCase();
        return query ? options.filter(o => this.label(o).toLowerCase().includes(query)) : options;
    }

    get hasValue(): boolean {
        return this.value() !== null && this.value() !== undefined && this.value() !== '';
    }

    label(option: any): string {
        return String(option?.[this.optionLabel()] ?? '');
    }

    writeValue(value: any) { this.value.set(value); }
    registerOnChange(fn: (value: any) => void) { this.onChange = fn; }
    registerOnTouched(fn: () => void) { this.onTouched = fn; }
    setDisabledState(disabled: boolean) { this.disabled.set(disabled); if (disabled) this.open.set(false); }

    toggle() {
        if (this.open()) this.close();
        else this.show();
    }

    private show() {
        if (this.disabled()) return;
        this.query.set('');
        this.width.set(this.trigger().nativeElement.offsetWidth);
        const options = this.options() ?? [];
        this.active.set(Math.max(0, options.findIndex(o => o[this.optionValue()] === this.value())));
        this.open.set(true);
    }

    attached() {
        setTimeout(() => {
            this.search()?.nativeElement.focus({ preventScroll: true });
            this.reveal();
        });
    }

    close(focus = false) {
        if (!this.open()) return;
        this.open.set(false);
        this.onTouched();
        if (focus) this.trigger().nativeElement.focus();
    }

    outside(event: MouseEvent) {
        if (!this.host.nativeElement.contains(event.target as Node)) this.close();
    }

    pick(option: any) {
        this.set(option[this.optionValue()]);
        this.close(true);
    }

    clear(event: Event) {
        event.stopPropagation();
        this.set(null);
        this.close();
    }

    filtered(query: string) {
        this.query.set(query);
        this.active.set(0);
    }

    onKey(event: KeyboardEvent) {
        const key = event.key;
        if (key === 'Tab') { this.close(true); return; }     // the browser then moves on from the field
        if (!this.open()) {
            if (key === 'Enter' || key === ' ' || key === 'ArrowDown' || key === 'ArrowUp') {
                event.preventDefault();
                event.stopPropagation();       // not also a shortcut of the page (space = play on the map pages)
                this.show();
            }
            return;
        }
        const typing = event.target instanceof HTMLInputElement;
        if (key === 'Escape') {
            this.close(true);          // only the list, not a dialog around it
        } else if (key === 'ArrowDown' || key === 'ArrowUp') {
            this.active.set(Math.min(Math.max(this.active() + (key === 'ArrowDown' ? 1 : -1), 0), this.shown.length - 1));
            setTimeout(() => this.reveal());
        } else if (key === 'Enter' || (key === ' ' && !typing)) {
            const option = this.shown[this.active()];
            if (option) this.pick(option);
        } else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    private set(value: any) {
        if (value === this.value()) return;
        this.value.set(value);
        this.onChange(value);
        this.changed.emit(value);
    }

    private reveal() {
        this.list()?.nativeElement.children[this.active()]?.scrollIntoView({ block: 'nearest' });
    }
}
