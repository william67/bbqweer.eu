import { Component, OnChanges, SimpleChanges, input, signal } from '@angular/core';

import { ChartComponent } from 'src/app/ui/chart.component';

// Light grey band on every other major step of the y-axis, counted from the bottom, behind grid and series
const yBandsPlugin = {
    id: 'yBands',
    beforeDraw(chart: any, _args: unknown, options: { step?: number }) {
        const y = chart.scales?.y;
        const step = options?.step;
        if (!y || !step) return;
        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.018)';
        for (let from = y.min; from < y.max; from += 2 * step) {
            const top    = y.getPixelForValue(Math.min(from + step, y.max));
            const bottom = y.getPixelForValue(from);
            ctx.fillRect(chartArea.left, top, chartArea.width, bottom - top);
        }
        ctx.restore();
    },
};

@Component({
    selector: 'app-my-knmi-chartjs',
    standalone: true,
    imports: [ChartComponent],
    templateUrl: './my-knmi-chartjs.component.html',
    styleUrl: './my-knmi-chartjs.component.css',
})
export class MyKnmiChartjsComponent implements OnChanges {
    readonly rows = input<any[]>([]);
    readonly configJson = input<string | null>(null);
    readonly title = input('');
    readonly selectedYear = input<string>();
    readonly selectedMonth = input<string>();
    readonly timebase = input<string | null>();

    readonly chartType = signal<'bar' | 'line' | 'scatter' | 'bubble' | 'pie' | 'doughnut' | 'polarArea' | 'radar'>('line');
    readonly chartData = signal<any>(null);
    readonly chartOptions = signal<any>(null);
    readonly noDataMessage = signal<string | null>(null);
    readonly chartPlugins = [yBandsPlugin];

    private lastConfigJson: string | null = null;
    private lastTimebase: string | null | undefined = undefined;

    ngOnChanges(changes: SimpleChanges) {
        if (changes['rows'] || changes['configJson']) {
            this.buildChart();
        }
    }

    private toDateStr(d: any): string {
        if (!d) return '';
        const dt = d instanceof Date ? d : new Date(d);
        return isNaN(dt.getTime()) ? String(d).slice(0, 10) : dt.toISOString().slice(0, 10);
    }

    private buildDailyData(): { rows: any[]; labels: string[] } {
        const year    = +this.selectedYear()!;
        const month   = +this.selectedMonth()!;
        const endDate = new Date(Date.UTC(year, month, 0));
        const mergedData: any[] = [];
        const labels:    string[] = [];
        let current = new Date(Date.UTC(year, month - 1, 1));
        while (current <= endDate) {
            const dateStr = current.toISOString().slice(0, 10);
            const day     = current.getUTCDate();
            const rows = this.rows();
            const dataEntry = rows.find((r: any) => this.toDateStr(r.datum) === dateStr)
                           || rows.find((r: any) => +r.dag === day)
                           || {};
            mergedData.push({ dagLabel: day, ...dataEntry });
            labels.push(String(day));
            current.setUTCDate(day + 1);
        }
        return { rows: mergedData, labels };
    }

    private buildMonthlyByMonth(cfg: any): { rows: any[]; labels: string[] } {
        const xField    = cfg.xAxisFieldMonth ?? 'maand';
        const monthNames = ['Jan','Feb','Mrt','Apr','Mei','Jun','Jul','Aug','Sep','Okt','Nov','Dec'];
        const mergedData: any[] = [];
        const labels:    string[] = [];
        for (let m = 1; m <= 12; m++) {
            const dataEntry = this.rows().find((r: any) => +r[xField] === m) || {};
            mergedData.push({ maandLabel: monthNames[m - 1], ...dataEntry });
            labels.push(monthNames[m - 1]);
        }
        return { rows: mergedData, labels };
    }

    private buildDecadeData(cfg: any): { rows: any[]; labels: string[] } {
        const monthNames  = ['Jan','Feb','Mrt','Apr','Mei','Jun','Jul','Aug','Sep','Okt','Nov','Dec'];
        const maandField  = cfg.xAxisFieldMonth ?? 'maand';
        const mergedData: any[] = [];
        const labels: string[]  = [];
        for (let m = 1; m <= 12; m++) {
            for (let d = 1; d <= 3; d++) {
                const label     = `${monthNames[m - 1]}-${d}`;
                const dataEntry = this.rows().find((r: any) => +r[maandField] === m && +r['decade'] === d) || {};
                mergedData.push({ decadeLabel: label, ...dataEntry });
                labels.push(label);
            }
        }
        return { rows: mergedData, labels };
    }

    private buildMonthlyByYear(cfg: any): { rows: any[]; labels: string[] } {
        const xField = cfg.xAxisFieldYear ?? 'jaar';
        const sorted = [...this.rows()].sort((a, b) => +a[xField] - +b[xField]);
        return { rows: sorted, labels: sorted.map(r => String(r[xField])) };
    }

    private buildChart() {
        let cfg: any = {};
        const configJson = this.configJson();
        if (configJson) {
            try { cfg = JSON.parse(configJson); } catch { cfg = {}; }
        }

        const isMonthly = this.timebase() === 'maand';
        const hasYear   = !!this.selectedYear();
        const hasMonth  = !!this.selectedMonth();

        if (isMonthly) {
            if (!hasYear && !hasMonth) {
                this.chartData.set(null);
                this.noDataMessage.set('Selecteer een jaar of een maand om de grafiek te tonen.');
                return;
            }
            if (hasYear && hasMonth) {
                this.chartData.set(null);
                this.noDataMessage.set('Selecteer óf een jaar óf een maand, niet beide.');
                return;
            }
        }

        this.noDataMessage.set(null);

        const rows = this.rows();
        if (!rows?.length) {
            const timebase = this.timebase();
            if (timebase === 'jaar' || timebase === 'decade' || timebase === 'seizoen') {
                this.noDataMessage.set('Selecteer een station om de grafiek te tonen.');
            } else if (timebase === 'uur') {
                this.noDataMessage.set('Selecteer een station, jaar en maand om de grafiek te tonen.');
            }
            this.chartData.set(null);
            return;
        }

        const timebase = this.timebase();
        const { rows: chartRows, labels } =
            timebase === 'dag' && hasMonth       ? this.buildDailyData()          :
            isMonthly && hasYear && !hasMonth          ? this.buildMonthlyByMonth(cfg)  :
            isMonthly && hasMonth && !hasYear          ? this.buildMonthlyByYear(cfg)   :
            timebase === 'jaar'
                ? { rows: rows, labels: rows.map((r: any) => String(r[cfg.xField ?? 'jaar'])) }
            : timebase === 'decade'
                ? this.buildDecadeData(cfg)
            : timebase === 'seizoen'
                ? { rows: rows, labels: rows.map((r: any) => String(r[cfg.xField ?? 'seizoen'])) }
            : timebase === 'uur'
                ? { rows: rows, labels: rows.map((r: any) => `${r['dag']}-${+r['uur'] - 1}`) }
                : { rows: rows, labels: rows.map((_: any, i: number) => String(i + 1)) };

        this.chartType.set((cfg.type || 'line') as any);

        // Markers differ per line so the series can be told apart without colour
        const markers = ['rect', 'triangle', 'circle', 'rectRot', 'star'];
        const datasets = (cfg.data?.datasets || []).map((ds: any, i: number) => ({
            ...ds,
            data:        chartRows.map((r: any) => {
                const v = r[ds.dataField] ?? null;
                return ds.skipZero && v !== null && +v === 0 ? null : v;
            }),
            // lower order is drawn on top: keep norm lines above the bars
            order:       ds.order       ?? ((ds.type || this.chartType()) === 'line' ? 0 : 1),
            tension:     ds.tension     ?? 0,
            pointStyle:  ds.pointStyle  ?? markers[i % markers.length],
            pointRadius: ds.pointRadius ?? 2,
            borderWidth: ds.borderWidth ?? 2,
            fill:        ds.fill        ?? false,
        }));

        this.chartData.set({ labels, datasets });

        const configChanged = configJson !== this.lastConfigJson || this.timebase() !== this.lastTimebase;
        this.lastConfigJson = configJson;
        this.lastTimebase   = this.timebase();

        if (configChanged || !this.chartOptions()) {
            this.chartOptions.set(this.buildOptions(cfg, datasets.length));
        }
    }

    private buildOptions(cfg: any, seriesCount: number): any {
        const scale = cfg.yAxis?.scale ?? {};
        // Monthly and yearly totals have their own range: 'monthlyChartMax', 'yearlyMajorTick', ...
        const timebase = this.timebase();
        const prefix = timebase === 'maand' ? 'monthly' : timebase === 'jaar' ? 'yearly' : null;
        const pick = (key: string): number | undefined =>
            (prefix ? scale[prefix + key[0].toUpperCase() + key.slice(1)] : undefined) ?? scale[key] ?? undefined;

        const yMin  = pick('chartMin');
        const yMax  = pick('chartMax');
        const major = pick('majorTick');
        const minor = pick('minorTick');
        const isMajor = (v: number) => !!major && Math.abs(v / major - Math.round(v / major)) < 1e-6;
        const withUnit = (v: number) => v.toLocaleString('nl-NL') + (cfg.unit ? ` ${cfg.unit}` : '');
        const axisTitle = (text: string | undefined) =>
            text ? { title: { display: true, text, color: '#6c757d' } } : {};

        const title = this.title();
        return {
            responsive:          true,
            maintainAspectRatio: false,
            animation:           false,
            plugins: {
                yBands:  { step: major },
                legend:  { display: seriesCount > 1, labels: { color: '#495057', usePointStyle: true } },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: (item: any) => `${item.dataset.label}: ${withUnit(item.parsed.y)}`,
                    },
                },
                ...(title ? { title: { display: true, text: title, color: '#495057' } } : {}),
            },
            scales: {
                x: {
                    ticks: { color: '#6c757d', maxRotation: 0 },
                    // Same layout as a bar chart for lines too: grid lines between the slots, points in the middle
                    offset: true,
                    grid:  { color: 'rgba(0,0,0,0.18)', offset: true },
                    ...axisTitle(this.timebase() === 'dag' ? cfg.xAxis?.title : undefined),
                },
                y: {
                    ticks: {
                        color: '#6c757d',
                        // A tick per minor step (grid line), a label only on the major steps
                        ...(minor ? { stepSize: minor, maxTicksLimit: 1000, autoSkip: false } : {}),
                        callback: (value: any) => !minor || isMajor(+value) ? withUnit(+value) : '',
                    },
                    grid: {
                        color: (ctx: any) => !minor || isMajor(ctx.tick?.value) ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.08)',
                    },
                    ...axisTitle(cfg.yAxis?.title),
                    ...(yMin != null ? { min: yMin } : {}),
                    ...(yMax != null ? { max: yMax } : {}),
                }
            }
        };
    }
}
