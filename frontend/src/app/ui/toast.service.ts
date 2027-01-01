import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Injectable, inject, signal } from '@angular/core';
import { ToastsComponent } from './toasts.component';

export interface Toast { id: number; severity: string; summary: string; detail: string; }

const LIFE_MS = 3000;

// Short messages that go away by themselves
@Injectable({ providedIn: 'root' })
export class ToastService {
    readonly toasts = signal<Toast[]>([]);

    private overlay = inject(Overlay);
    private ref: OverlayRef | null = null;
    private nextId = 0;

    show(severity: string, summary: string, detail: string) {
        const id = this.nextId++;
        this.toasts.update(list => [...list, { id, severity, summary, detail }]);
        this.raise();
        setTimeout(() => this.remove(id), LIFE_MS);
    }

    remove(id: number) {
        this.toasts.update(list => list.filter(t => t.id !== id));
        if (!this.toasts().length) {
            this.ref?.dispose();
            this.ref = null;
        }
    }

    // A new overlay each time: the one opened last lies on top, also above an open dialog
    private raise() {
        this.ref?.dispose();
        this.ref = this.overlay.create({ positionStrategy: this.overlay.position().global().top('70px').right('20px') });
        this.ref.attach(new ComponentPortal(ToastsComponent));
    }
}
