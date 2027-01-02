import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, booleanAttribute, contentChild, input, ChangeDetectionStrategy } from '@angular/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// A plain HTML table with the shared look (_tables.scss). The page gives the rows and two templates:
// <ng-template #head><tr><th>..</th></tr></ng-template>  and  <ng-template #row let-r><tr><td>..</td></tr></ng-template>
// With scrollHeight the table scrolls under a fixed header.
@Component({
    selector: 'app-simple-table',
    standalone: true,
    imports: [NgTemplateOutlet, MatProgressSpinnerModule],
    template: `
        <div class="scroll" [class.fixed-head]="scrollHeight()" [style.max-height]="scrollHeight()">
          <table class="app-grid" [class.gridlines]="gridlines()" [class.striped]="striped()" [class.hover]="hover()">
            <thead><ng-container [ngTemplateOutlet]="head()!"></ng-container></thead>
            <tbody>
              @for (item of rows() ?? []; track $index) {
                <ng-container [ngTemplateOutlet]="row()!" [ngTemplateOutletContext]="{ $implicit: item }"></ng-container>
              }
            </tbody>
          </table>
        </div>
        @if (!rows()?.length && !loading() && empty()) {
          <div class="app-grid-empty">{{ empty() }}</div>
        }
        @if (loading()) {
          <div class="loading"><mat-spinner diameter="40"></mat-spinner></div>
        }`,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
        :host { display: block; position: relative; min-width: 0; }
        .scroll { overflow: auto; }
        .loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
                   min-height: 4rem; background: rgba(255, 255, 255, 0.6); }
        :host ::ng-deep .fixed-head thead th { position: sticky; top: 0; z-index: 1; }
    `],
})
export class SimpleTableComponent {
    rows         = input<readonly any[] | null | undefined>([]);
    empty        = input('');
    loading      = input(false, { transform: booleanAttribute });
    gridlines    = input(false, { transform: booleanAttribute });
    striped      = input(false, { transform: booleanAttribute });
    hover        = input(false, { transform: booleanAttribute });
    scrollHeight = input<string | null>(null);

    head = contentChild<TemplateRef<unknown>>('head');
    row  = contentChild<TemplateRef<unknown>>('row');
}
