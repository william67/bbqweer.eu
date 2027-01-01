import { Injectable, inject } from '@angular/core';
import { ToastService } from '../ui/toast.service';

@Injectable({
  providedIn: 'root'
})
export class MessageServiceWrapper {

  private toasts = inject(ToastService);

  showMessage(severity: string, summary: string, detail: string) {
    this.toasts.show(severity, summary, detail);
  }
}
