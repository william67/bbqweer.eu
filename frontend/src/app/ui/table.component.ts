import { MatIcon } from '@angular/material/icon';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { PaginatorComponent } from './paginator.component';

export interface TableColumn {
    field: string;
    header: string;
    sort?: string;                                          // field to sort on, when not the shown one
    type?: 'text' | 'number' | 'date' | 'timestamp';
    decimals?: number;
    width?: number;                                         // share of the total width
}

const collator = new Intl.Collator(undefined, { numeric: true });

// Table built from a list of columns: sort by a click on the header, pages when pageSizes is given.
// With editable each header has a pencil; (edit) gives the column.
@Component({
    selector: 'app-table',
    standalone: true,
    imports: [MatIcon, DatePipe, DecimalPipe, MatSortModule, MatTableModule, PaginatorComponent],
    templateUrl: './table.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./table.component.scss'],
})
export class TableComponent {
    rows      = input<readonly any[] | null | undefined>([]);
    columns   = input<TableColumn[]>([]);
    pageSizes = input<number[]>([]);
    editable  = input(false);
    edit      = output<TableColumn>();

    readonly sorting = signal<Sort>({ active: '', direction: '' });
    readonly page = signal(0);
    private readonly chosenSize = signal<number | null>(null);
    readonly pageSize = computed(() => this.chosenSize() ?? this.pageSizes()[0] ?? 0);

    readonly names = computed(() => this.columns().map(c => c.field));
    private readonly totalWidth = computed(() => this.columns().reduce((sum, c) => sum + (c.width || 5), 0));

    private readonly sorted = computed(() => {
        const rows = this.rows() ?? [];
        const { active, direction } = this.sorting();
        const column = this.columns().find(c => c.field === active);
        if (!column || !direction) return rows;
        const key = column.sort || column.field;
        const sign = direction === 'asc' ? 1 : -1;
        return [...rows].sort((a, b) => sign * compare(a[key], b[key]));
    });

    readonly visible = computed(() => {
        const rows = this.sorted(), size = this.pageSize();
        return size ? rows.slice(this.page() * size, (this.page() + 1) * size) : [...rows];
    });

    constructor() {
        effect(() => {
            this.rows();
            untracked(() => this.page.set(0));              // other data: back to page 1
        });
    }

    onSort(sort: Sort) {
        this.sorting.set(sort);
        this.page.set(0);
    }

    onSize(size: number) {
        this.chosenSize.set(size);
        this.page.set(0);
    }

    sortIcon(column: TableColumn): string {
        const { active, direction } = this.sorting();
        if (active !== column.field || !direction) return 'swap_vert';
        return direction === 'asc' ? 'arrow_upward' : 'arrow_downward';
    }

    share(column: TableColumn): number {
        return (column.width || 5) / this.totalWidth() * 100;
    }

    digits(column: TableColumn): string {
        const d = column.decimals ?? 2;
        return `1.${d}-${d}`;
    }
}

// Empty values first, numbers by value, the rest as text
function compare(a: any, b: any): number {
    const aEmpty = a === null || a === undefined || a === '';
    const bEmpty = b === null || b === undefined || b === '';
    if (aEmpty || bEmpty) return aEmpty && bEmpty ? 0 : aEmpty ? -1 : 1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return collator.compare(String(a), String(b));
}
