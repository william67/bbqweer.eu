import { MatIcon } from '@angular/material/icon';
import { Component, computed, input, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectComponent } from './select.component';

const LINKS = 5;

// Page bar under a table: counter, first / previous / page numbers / next / last, and the number of rows per page
@Component({
    selector: 'app-paginator',
    standalone: true,
    imports: [MatIcon, FormsModule, SelectComponent],
    template: `
        <span class="report">Showing {{ from() }} to {{ to() }} of {{ length() }} entries</span>
        <button type="button" aria-label="Eerste pagina" [disabled]="page() === 0" (click)="go(0)"><mat-icon>keyboard_double_arrow_left</mat-icon></button>
        <button type="button" aria-label="Vorige pagina" [disabled]="page() === 0" (click)="go(page() - 1)"><mat-icon>chevron_left</mat-icon></button>
        @for (p of links(); track p) {
          <button type="button" [class.current]="p === page()" [attr.aria-current]="p === page() ? 'page' : null" (click)="go(p)">{{ p + 1 }}</button>
        }
        <button type="button" aria-label="Volgende pagina" [disabled]="page() >= pages() - 1" (click)="go(page() + 1)"><mat-icon>chevron_right</mat-icon></button>
        <button type="button" aria-label="Laatste pagina" [disabled]="page() >= pages() - 1" (click)="go(pages() - 1)"><mat-icon>keyboard_double_arrow_right</mat-icon></button>
        <app-select [options]="sizeOptions()" [ngModel]="pageSize()" (changed)="sizeChange.emit($event)"></app-select>`,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
        :host { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.25rem; padding: 0.5rem 1rem;
                color: var(--p-surface-500); }
        .report { margin-right: 0.5rem; }
        button { min-width: 2.5rem; height: 2.5rem; border: 0; border-radius: 50%; background: transparent; color: inherit;
                 font: inherit; cursor: pointer; }
        button:hover:not(:disabled):not(.current) { background: var(--p-surface-100); }
        button:focus-visible { outline: 2px solid var(--p-primary-500); outline-offset: -2px; }
        button:disabled { opacity: 0.5; cursor: default; }
        button.current { background: var(--p-primary-50); color: var(--p-primary-700); }
        app-select { min-width: 5.5rem; margin-left: 0.5rem; }
    `],
})
export class PaginatorComponent {
    length    = input(0);
    page      = input(0);                   // first page is 0
    pageSize  = input(10);
    pageSizes = input<number[]>([]);

    pageChange = output<number>();
    sizeChange = output<number>();

    readonly pages = computed(() => Math.max(1, Math.ceil(this.length() / this.pageSize())));
    readonly from = computed(() => this.length() ? this.page() * this.pageSize() + 1 : 0);
    readonly to = computed(() => Math.min((this.page() + 1) * this.pageSize(), this.length()));
    readonly sizeOptions = computed(() => this.pageSizes().map(n => ({ label: String(n), value: n })));

    // Up to five page numbers around the current one
    readonly links = computed(() => {
        const count = Math.min(LINKS, this.pages());
        const first = Math.min(Math.max(0, this.page() - Math.floor(LINKS / 2)), this.pages() - count);
        return Array.from({ length: count }, (_, i) => first + i);
    });

    go(page: number) {
        this.pageChange.emit(page);
    }
}
