import { AfterViewInit, Component, ElementRef, OnChanges, OnDestroy, inject, input, viewChild } from '@angular/core';
import Chart from 'chart.js/auto';

// A Chart.js chart on a canvas. Rebuilt when an input changes; the host takes the size it is given.
@Component({
    selector: 'app-chart',
    standalone: true,
    template: '<canvas #canvas role="img"></canvas>',
    styles: [':host { display: block; position: relative; }'],
})
export class ChartComponent implements AfterViewInit, OnChanges, OnDestroy {
    type    = input.required<string>();
    data    = input<any>();
    options = input<any>();
    plugins = input<any[]>([]);

    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private chart: Chart | null = null;
    private ready = false;

    ngAfterViewInit() { this.ready = true; this.draw(); }
    ngOnChanges()     { if (this.ready) this.draw(); }
    ngOnDestroy()     { this.destroy(); }

    // Chart.js animates and handles the mouse itself: without Zone.js that does not touch change detection.
    private draw() {
        this.destroy();
        const options = { ...(this.options() ?? {}) };
        this.chart = new Chart(this.canvas().nativeElement, {
            type: this.type() as any, data: this.data(), options, plugins: this.plugins(),
        });
    }

    private destroy() {
        this.chart?.destroy();
        this.chart = null;
    }
}
