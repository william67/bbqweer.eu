import { AfterViewInit, Component, ElementRef, NgZone, OnChanges, OnDestroy, inject, input, ChangeDetectionStrategy, viewChild } from '@angular/core';
import Chart from 'chart.js/auto';

// A Chart.js chart on a canvas. Rebuilt when an input changes; the host takes the size it is given.
@Component({
    selector: 'app-chart',
    standalone: true,
    template: '<canvas #canvas role="img"></canvas>',
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [':host { display: block; position: relative; }'],
})
export class ChartComponent implements AfterViewInit, OnChanges, OnDestroy {
    type    = input.required<string>();
    data    = input<any>();
    options = input<any>();
    plugins = input<any[]>([]);

    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

    private zone = inject(NgZone);
    private chart: Chart | null = null;
    private ready = false;

    ngAfterViewInit() { this.ready = true; this.draw(); }
    ngOnChanges()     { if (this.ready) this.draw(); }
    ngOnDestroy()     { this.destroy(); }

    // Outside Angular, so that mouse moves and animation frames do not run change detection.
    // A click handler of the caller does change the page, so that one runs inside again.
    private draw() {
        this.destroy();
        const options = { ...(this.options() ?? {}) };
        const onClick = options.onClick;
        if (onClick) options.onClick = (...args: any[]) => this.zone.run(() => onClick(...args));
        this.zone.runOutsideAngular(() => {
            this.chart = new Chart(this.canvas().nativeElement, {
                type: this.type() as any, data: this.data(), options, plugins: this.plugins(),
            });
        });
    }

    private destroy() {
        this.chart?.destroy();
        this.chart = null;
    }
}
