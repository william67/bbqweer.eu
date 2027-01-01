import { Directive, ElementRef, HostListener, forwardRef, inject, input, numberAttribute } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

// Number field in Dutch notation with fixed decimals and the unit in the text ("5.000 W", "3,0").
// Keeps the value inside min/max; arrow up/down steps. The input must be type="text".
@Directive({
    selector: 'input[appNumber]',
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => NumberDirective), multi: true }],
    host: { inputmode: 'decimal' },
})
export class NumberDirective implements ControlValueAccessor {
    min      = input(-Infinity, { transform: numberAttribute });
    max      = input(Infinity,  { transform: numberAttribute });
    step     = input(1,         { transform: numberAttribute });
    decimals = input(0,         { transform: numberAttribute });
    suffix   = input('');

    private el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    private value: number | null = null;
    private onChange: (v: number) => void = () => {};
    private onTouched: () => void = () => {};

    writeValue(v: number | null)               { this.value = v; this.show(); }
    registerOnChange(fn: (v: number) => void)  { this.onChange = fn; }
    registerOnTouched(fn: () => void)          { this.onTouched = fn; }
    setDisabledState(disabled: boolean)        { this.el.disabled = disabled; }

    // While typing only values inside the range are passed on; the rest is corrected on leaving
    @HostListener('input')
    typed() {
        const n = this.parse(this.el.value);
        if (n !== null && n >= this.min() && n <= this.max()) this.set(n);
    }

    @HostListener('blur')
    @HostListener('keydown.enter')
    leave() {
        this.commit(this.parse(this.el.value) ?? this.value ?? 0);
        this.onTouched();
    }

    @HostListener('keydown.arrowup', ['$event', '1'])
    @HostListener('keydown.arrowdown', ['$event', '-1'])
    arrow(event: Event, direction: number) {
        event.preventDefault();
        this.commit((this.parse(this.el.value) ?? 0) + direction * this.step());
    }

    private commit(n: number) {
        this.set(Math.min(this.max(), Math.max(this.min(), n)));
        this.show();
    }

    private set(n: number) {
        const factor = 10 ** this.decimals();
        const rounded = Math.round(n * factor) / factor;
        if (rounded === this.value) return;
        this.value = rounded;
        this.onChange(rounded);
    }

    private show() {
        const digits = { minimumFractionDigits: this.decimals(), maximumFractionDigits: this.decimals() };
        this.el.value = this.value === null || this.value === undefined
            ? '' : this.value.toLocaleString('nl-NL', digits) + this.suffix();
    }

    // "5.000 W" -> 5000, "2,5" -> 2.5; a dot that cannot be a thousands separator counts as decimal
    private parse(text: string): number | null {
        let s = text.replace(this.suffix().trim(), '').replace(/\s/g, '');
        if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
        const n = Number(s);
        return s === '' || Number.isNaN(n) ? null : n;
    }
}
