import { MatIcon } from '@angular/material/icon';
import { A11yModule } from '@angular/cdk/a11y';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { hasModifierKey } from '@angular/cdk/keycodes';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
  Component, NgZone, OnDestroy, TemplateRef, ViewContainerRef, booleanAttribute, effect, inject, input, model, output, untracked,
  ChangeDetectionStrategy,
  viewChild
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

let nextId = 0;

// Dialog on the CDK overlay, opened and closed by [(visible)].
// Body between the tags; own header with the attribute app-header; buttons in <ng-container ngProjectAs="[app-footer]">.
// Not modal: no backdrop, the page behind stays usable. Without top/left it is centred.
@Component({
    selector: 'app-dialog',
    standalone: true,
    imports: [MatIcon, A11yModule, DragDropModule, MatButtonModule],
    templateUrl: './dialog.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./dialog.component.scss'],
})
export class DialogComponent implements OnDestroy {
    visible         = model(false);
    header          = input('');
    modal           = input(false, { transform: booleanAttribute });
    closable        = input(true, { transform: booleanAttribute });
    draggable       = input(true, { transform: booleanAttribute });
    focusOnShow     = input(true, { transform: booleanAttribute });
    dismissableMask = input(false, { transform: booleanAttribute });
    width           = input<string | null>(null);
    height          = input<string | null>(null);
    top             = input<string | null>(null);
    left            = input<string | null>(null);
    styleClass      = input('');

    shown  = output<void>();
    hidden = output<void>();

    private readonly template = viewChild.required<TemplateRef<unknown>>('panel');

    readonly titleId = `app-dialog-${nextId++}`;

    private overlay = inject(Overlay);
    private container = inject(ViewContainerRef);
    private zone = inject(NgZone);
    private ref: OverlayRef | null = null;
    private previousFocus: HTMLElement | null = null;
    private destroyed = false;

    constructor() {
        // Not inside the effect itself: attaching creates a view
        effect(() => {
            const visible = this.visible();
            untracked(() => queueMicrotask(() => visible ? this.show() : this.hide()));
        });
    }

    ngOnDestroy() {
        this.destroyed = true;
        const ref = this.ref;
        this.ref = null;
        ref?.dispose();
    }

    close() {
        this.visible.set(false);
    }

    private show() {
        if (this.ref || this.destroyed || !this.visible()) return;
        this.previousFocus = document.activeElement as HTMLElement | null;

        const top = this.top(), left = this.left();
        let position = this.overlay.position().global();
        position = top ? position.top(top) : position.centerVertically();
        position = left ? position.left(left) : position.centerHorizontally();

        const ref = this.ref = this.overlay.create({
            positionStrategy: position,
            panelClass: 'app-dialog-pane',
            hasBackdrop: this.modal(),
            backdropClass: 'app-backdrop',
            scrollStrategy: this.modal() ? this.overlay.scrollStrategies.block() : this.overlay.scrollStrategies.noop(),
            disposeOnNavigation: true,
        });
        ref.attach(new TemplatePortal(this.template(), this.container));
        ref.backdropClick().subscribe(() => this.zone.run(() => { if (this.dismissableMask()) this.close(); }));
        ref.keydownEvents().subscribe(event => {
            if (event.key !== 'Escape' || hasModifierKey(event) || !this.closable()) return;
            event.preventDefault();
            this.zone.run(() => this.close());
        });
        // Taken away by something else (navigation)
        ref.detachments().subscribe(() => {
            if (this.ref !== ref) return;
            this.ref = null;
            this.visible.set(false);
            this.hidden.emit();
        });

        setTimeout(() => {
            if (this.ref !== ref) return;
            if (this.modal() || this.focusOnShow()) this.focus(ref.overlayElement);
            this.zone.run(() => this.shown.emit());
        });
    }

    private hide() {
        const ref = this.ref;
        if (!ref || this.visible()) return;
        this.ref = null;
        const hadFocus = ref.overlayElement.contains(document.activeElement);
        ref.dispose();
        if (hadFocus) this.previousFocus?.focus();
        this.hidden.emit();
    }

    private focus(element: HTMLElement) {
        const target = element.querySelector<HTMLElement>('[autofocus]')
            ?? element.querySelector<HTMLElement>('.app-dialog-content input:not([type=hidden]):not([disabled]), .app-dialog-content textarea')
            ?? element.querySelector<HTMLElement>('.app-dialog');
        target?.focus();
    }
}
