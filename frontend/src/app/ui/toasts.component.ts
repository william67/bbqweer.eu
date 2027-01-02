import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ToastService } from './toast.service';

// The stack of messages top right; put on the screen by ToastService
@Component({
    selector: 'app-toasts',
    standalone: true,
    template: `
        @for (toast of service.toasts(); track toast.id) {
          <div class="toast" [class]="toast.severity" role="status">
            <i class="pi icon" [class]="icons[toast.severity]"></i>
            <div class="text">
              <div class="summary">{{ toast.summary }}</div>
              <div class="detail">{{ toast.detail }}</div>
            </div>
            <button type="button" aria-label="Sluiten" (click)="service.remove(toast.id)"><i class="pi pi-times"></i></button>
          </div>
        }`,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
        :host { display: flex; flex-direction: column; gap: 0.75rem; width: min(25rem, calc(100vw - 2.5rem)); }
        .toast { display: flex; align-items: flex-start; gap: 0.75rem; padding: 0.75rem 1rem; border: 1px solid; border-radius: 6px;
                 box-shadow: 0 4px 8px rgba(0, 0, 0, 0.08); }
        .success { color: #16a34a; background: #f0fdf4; border-color: #bbf7d0; }
        .error   { color: #dc2626; background: #fef2f2; border-color: #fecaca; }
        .warn    { color: #ca8a04; background: #fefce8; border-color: #fef08a; }
        .info    { color: #2563eb; background: #eff6ff; border-color: #bfdbfe; }
        .icon { font-size: 1.125rem; margin-top: 0.1rem; }
        .text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
        .summary { font-weight: 600; }
        .detail { color: var(--p-surface-700); font-size: 0.875rem; margin-top: 0.25rem; }
        button { background: none; border: 0; padding: 0; color: inherit; cursor: pointer; }
    `],
})
export class ToastsComponent {
    readonly service = inject(ToastService);
    readonly icons: Record<string, string> = {
        success: 'pi-check-circle', error: 'pi-times-circle', warn: 'pi-exclamation-triangle', info: 'pi-info-circle',
    };
}
