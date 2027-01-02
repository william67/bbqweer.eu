import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthService } from 'src/app/services/auth.service';
import { DownloadBucket, ServerTaskRunsService } from 'src/app/services/server-task-runs.service';
import { formatBytes } from 'src/app/utils/format.util';
import { MatCheckbox } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';
import { MatButtonToggleGroup, MatButtonToggle } from '@angular/material/button-toggle';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ChartComponent } from '../../ui/chart.component';
import { SimpleTableComponent } from '../../ui/simple-table.component';
import { DecimalPipe, DatePipe } from '@angular/common';

// Fixed order and colour per component, so a component keeps its colour in every chart and range
const COMPONENTS: { key: string; label: string; color: string }[] = [
    { key: 'weather-maps-sync:harmonie', label: 'Weerkaarten · HARMONIE', color: '#e15759' },
    { key: 'weather-maps-sync:gfs', label: 'Weerkaarten · GFS', color: '#f28e2b' },
    { key: 'weather-maps-sync:icon-eu', label: 'Weerkaarten · ICON-EU', color: '#76b7b2' },
    { key: 'weather-maps-sync:ecmwf', label: 'Weerkaarten · ECMWF', color: '#59a14f' },
    { key: 'radar-maps-sync', label: 'Regenradar', color: '#4e79a7' },
    { key: 'knmidata-sync:etmgeg', label: 'KNMI · daggegevens', color: '#b07aa1' },
    { key: 'knmidata-sync:uurgeg', label: 'KNMI · uurgegevens', color: '#9c755f' },
    { key: 'knmidata-sync:neerslaggeg', label: 'KNMI · neerslag', color: '#d4a6c8' },
    { key: 'satellites-sync', label: 'Satellieten', color: '#5f6b7a' },
    { key: 'energy-prices-sync', label: 'Energieprijzen', color: '#edc948' },
    { key: 'tomtom-incidents-sync', label: 'TomTom', color: '#ff9da7' },
];
const EXTRA_COLOR = '#a0a0a0';
const CHARTS_PREFIX = 'weather-maps-sync';

interface Share { key: string; label: string; color: string; total: number; perDay: number | null; share: number; }
interface Day { key: string; date: Date; byKey: Map<string, number>; hours: Map<string, number>[]; }

@Component({
    selector: 'app-downloads',
    templateUrl: './downloads.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatCheckbox, FormsModule, MatButtonToggleGroup, MatButtonToggle, MatButton, MatIcon, ChartComponent, SimpleTableComponent, DecimalPipe, DatePipe]
})
export class DownloadsComponent implements OnInit, OnDestroy {
    private runsService = inject(ServerTaskRunsService);
    private auth = inject(AuthService);


    loading = false;
    errorMessage: string | null = null;
    loggedIn = false;

    range = 7;
    rangeOptions = [{ label: '7 dagen', value: 7 }, { label: '30 dagen', value: 30 }];
    withoutCharts = false;

    private buckets: DownloadBucket[] = [];
    private days: Day[] = [];                 // the last 30 local days, oldest first
    private firstLogDay: string | null = null; // the log started during this day
    private dayKeys: string[] = [];           // the days in the chart, for the click
    private authSub?: Subscription;
    selectedDay: string | null = null;
    selectedDate: Date | null = null;

    // Cached (not getters): these feed child components
    tiles: { title: string; value: string; note: string }[] = [];
    shares: Share[] = [];
    dayData: any = { labels: [], datasets: [] };
    hourData: any = { labels: [], datasets: [] };
    shareData: any = { labels: [], datasets: [] };
    dayOptions: any;
    hourOptions: any;
    shareOptions: any;

    readonly formatBytes = formatBytes;

    ngOnInit(): void {
        this.initOptions();
        this.loggedIn = this.auth.isLoggedIn;
        if (this.loggedIn) this.load();
        this.authSub = this.auth.authChanged$.subscribe(() => {
            this.loggedIn = this.auth.isLoggedIn;
            if (this.loggedIn) this.load();
            else { this.buckets = []; this.build(); }
        });
    }

    ngOnDestroy(): void {
        this.authSub?.unsubscribe();
    }

    load() {
        this.loading = true;
        this.errorMessage = null;
        this.runsService.getDownloads().subscribe({
            next: buckets => {
                this.buckets = buckets;
                this.loading = false;
                this.build();
            },
            error: err => {
                this.loading = false;
                this.errorMessage = err.error?.error || err.message || 'Er is een fout opgetreden';
            }
        });
    }

    // Groups the UTC hours into local days and hours, then refreshes everything on screen
    build() {
        const byDay = new Map<string, Day>();
        this.days = [];
        const now = new Date();
        for (let i = 29; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const day: Day = { key: this.dayKey(date), date, byKey: new Map(), hours: Array.from({ length: 24 }, () => new Map()) };
            this.days.push(day);
            byDay.set(day.key, day);
        }
        const first = this.buckets.reduce((min, b) => Math.min(min, new Date(b.hour).getTime()), Infinity);
        this.firstLogDay = isFinite(first) ? this.dayKey(new Date(first)) : null;
        for (const b of this.buckets) {
            if (this.withoutCharts && b.key.startsWith(CHARTS_PREFIX)) continue;
            const time = new Date(b.hour);
            const day = byDay.get(this.dayKey(time));
            if (!day) continue;
            day.byKey.set(b.key, (day.byKey.get(b.key) ?? 0) + b.bytes);
            const hour = day.hours[time.getHours()];
            hour.set(b.key, (hour.get(b.key) ?? 0) + b.bytes);
        }
        if (!this.selectedDay || !byDay.has(this.selectedDay)) this.selectedDay = this.days[29].key;
        this.buildTiles();
        this.buildRange();
        this.buildHours();
    }

    buildRange() {
        const days = this.days.slice(-this.range);
        this.dayKeys = days.map(d => d.key);
        const present = this.componentsIn(days.map(d => d.byKey));
        this.dayData = {
            labels: days.map(d => d.date.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' })),
            datasets: present.map(c => ({ label: c.label, backgroundColor: c.color, data: days.map(d => d.byKey.get(c.key) ?? 0) }))
        };

        // Average over whole days only; the log may be younger than the range
        const whole = days.filter(d => this.isWholeDay(d));
        const totals = present.map(c => ({ ...c, total: days.reduce((s, d) => s + (d.byKey.get(c.key) ?? 0), 0) }));
        const sum = totals.reduce((s, c) => s + c.total, 0) || 1;
        this.shares = totals
            .map(c => ({
                ...c,
                perDay: whole.length ? whole.reduce((s, d) => s + (d.byKey.get(c.key) ?? 0), 0) / whole.length : null,
                share: c.total / sum * 100
            }))
            .sort((a, b) => b.total - a.total);
        this.shareData = {
            labels: this.shares.map(s => s.label),
            datasets: [{ data: this.shares.map(s => s.total), backgroundColor: this.shares.map(s => s.color) }]
        };
    }

    buildHours() {
        const day = this.days.find(d => d.key === this.selectedDay);
        if (!day) return;
        this.selectedDate = day.date;
        const present = this.componentsIn(day.hours);
        this.hourData = {
            labels: day.hours.map((_, h) => String(h).padStart(2, '0') + ':00'),
            datasets: present.map(c => ({ label: c.label, backgroundColor: c.color, data: day.hours.map(h => h.get(c.key) ?? 0) }))
        };
    }

    private buildTiles() {
        const total = (d: Day) => Array.from(d.byKey.values()).reduce((s, v) => s + v, 0);
        const today = this.days[29], yesterday = this.days[28];
        const week = this.days.slice(22, 29).filter(d => this.isWholeDay(d));
        const month = this.days.filter(d => d.byKey.size > 0);
        this.tiles = [
            { title: 'Vandaag', value: formatBytes(total(today)), note: 'tot nu toe' },
            { title: 'Gisteren', value: formatBytes(total(yesterday)), note: yesterday.date.toLocaleDateString('nl-NL') },
            { title: 'Gemiddeld per dag', value: week.length ? formatBytes(week.reduce((s, d) => s + total(d), 0) / week.length) : '–',
              note: week.length === 1 ? '1 hele dag' : `${week.length} hele dagen (max. 7)` },
            { title: 'Totaal', value: formatBytes(month.reduce((s, d) => s + total(d), 0)), note: `${month.length} dagen in de log` },
        ];
    }

    // Not today (still running) and not the day the log started
    private isWholeDay(day: Day): boolean {
        return day.byKey.size > 0 && day !== this.days[29] && day.key !== this.firstLogDay;
    }

    private componentsIn(maps: Map<string, number>[]) {
        const keys = new Set<string>();
        maps.forEach(m => m.forEach((_, k) => keys.add(k)));
        const known = COMPONENTS.filter(c => keys.has(c.key));
        const extra = Array.from(keys).filter(k => !COMPONENTS.some(c => c.key === k))
            .map(k => ({ key: k, label: k, color: EXTRA_COLOR }));
        return [...known, ...extra];
    }

    private dayKey(d: Date): string {
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    private initOptions() {
        const style = getComputedStyle(document.documentElement);
        const text = style.getPropertyValue('--text-color') || '#495057';
        const grid = style.getPropertyValue('--surface-border') || '#dfe7ef';
        const bars = () => ({
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'bottom', labels: { color: text, boxWidth: 12 } },
                tooltip: {
                    filter: (item: any) => item.parsed.y > 0,
                    callbacks: {
                        label: (ctx: any) => `${ctx.dataset.label}: ${formatBytes(ctx.parsed.y)}`,
                        footer: (items: any[]) => 'Totaal: ' + formatBytes(items.reduce((s, i) => s + i.parsed.y, 0))
                    }
                }
            },
            scales: {
                x: { stacked: true, ticks: { color: text }, grid: { display: false } },
                // steps in binary units, so the axis reads 5 GB and not 4.7 GB
                y: {
                    stacked: true, grid: { color: grid },
                    afterBuildTicks: (axis: any) => {
                        if (!(axis.max > 1)) return;
                        const unit = 1024 ** Math.floor(Math.log(axis.max) / Math.log(1024));
                        const raw = axis.max / unit / 5;
                        const power = 10 ** Math.floor(Math.log10(raw));
                        const step = [1, 2, 5, 10].map(f => f * power).find(v => v >= raw)! * unit;
                        axis.ticks = Array.from({ length: Math.floor(axis.max / step) + 1 }, (_, i) => ({ value: i * step }));
                    },
                    ticks: { color: text, callback: (v: number) => formatBytes(v) }
                }
            }
        });
        this.dayOptions = {
            ...bars(),
            onClick: (_: any, elements: any[]) => {
                if (!elements.length) return;
                this.selectedDay = this.dayKeys[elements[0].index];
                this.buildHours();
            },
            onHover: (event: any, elements: any[]) => event.native.target.style.cursor = elements.length ? 'pointer' : 'default'
        };
        this.hourOptions = bars();
        this.shareOptions = {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            cutout: '62%',
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (ctx: any) => `${ctx.label}: ${formatBytes(ctx.parsed)}` } }
            }
        };
    }
}
