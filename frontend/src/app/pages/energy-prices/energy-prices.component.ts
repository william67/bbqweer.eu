import { Component, OnInit, computed, signal, inject } from '@angular/core';
import { EnergyPricesService, PriceRow } from 'src/app/services/energy-prices.service';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ChartComponent } from '../../ui/chart.component';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { DatePickerComponent } from '../../ui/date-picker.component';

interface PricePoint { label: string; price: number; isNow: boolean; }

@Component({
    selector: 'app-energy-prices',
    templateUrl: './energy-prices.component.html',
    styleUrls: ['./energy-prices.component.scss'],
    imports: [MatProgressSpinner, ChartComponent, MatButton, MatIcon, DatePickerComponent]
})
export class EnergyPricesComponent implements OnInit {
    private svc = inject(EnergyPricesService);

    readonly loading      = signal(false);
    readonly errorMessage = signal<string | null>(null);
    private readonly rows = signal<PriceRow[]>([]);
    readonly updatedAt    = signal('');

    // today and tomorrow (local time), with the figures of the cards
    readonly prices = computed(() => {
        const now         = new Date();
        const todayStr    = this.localDateStr(now);
        const tomorrow    = new Date(now.getTime() + 86400000);
        const tomorrowStr = this.localDateStr(tomorrow);

        const byLocal: Record<string, PricePoint[]> = {};
        for (const row of this.rows()) {
            const dateStr   = (row.priceDate as string).slice(0, 10);
            const dt        = new Date(`${dateStr}T${String(row.priceHour).padStart(2, '0')}:00:00Z`);
            const localDate = this.localDateStr(dt);
            const localHour = dt.getHours();
            const isNow     = localDate === todayStr && localHour === now.getHours();
            (byLocal[localDate] ??= []).push({ label: `${String(localHour).padStart(2, '0')}:00`, price: row.priceKwh, isNow });
        }

        const todayRows    = (byLocal[todayStr]    || []).sort((a, b) => a.label.localeCompare(b.label));
        const tomorrowRows = (byLocal[tomorrowStr] || []).sort((a, b) => a.label.localeCompare(b.label));
        const dayLabel = (d: Date) => d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

        return {
            todayLabel:    dayLabel(now),
            tomorrowLabel: dayLabel(tomorrow),
            todayData:     this.buildDataset(todayRows),
            tomorrowData:  this.buildDataset(tomorrowRows),
            today:         this.stats(todayRows),
            tomorrow:      this.stats(tomorrowRows),
            currentPrice:  todayRows.find(r => r.isNow)?.price ?? null,
        };
    });

    readonly historicalSelectedDate = signal<Date | null>(null);
    private readonly historicalItems = signal<PricePoint[] | null>(null);
    readonly historicalLoading = signal(false);
    readonly historicalDate = computed(() =>
        this.historicalSelectedDate()?.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) ?? '');
    readonly historicalData  = computed(() => this.buildDataset(this.historicalItems() ?? []));
    readonly historicalStats = computed(() => this.stats(this.historicalItems() ?? []));
    readonly maxHistoricalDate = new Date();

    readonly chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (ctx: any) => `€ ${Number(ctx.raw).toFixed(4)} /kWh` } }
        },
        scales: { y: { ticks: { callback: (v: number) => `€ ${v.toFixed(3)}` } } }
    };

    ngOnInit() {
        this.load();
    }

    load() {
        this.loading.set(true);
        this.errorMessage.set(null);
        this.svc.getPrices().subscribe({
            next: (rows) => {
                this.loading.set(false);
                this.rows.set(rows);
                this.updatedAt.set(new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }));
            },
            error: (err) => { this.loading.set(false); this.errorMessage.set(err.message || 'Fout bij ophalen prijzen'); }
        });
    }

    onHistoricalDateChange(date: Date | null) {
        this.historicalSelectedDate.set(date);
        this.historicalItems.set(null);
        if (!date) return;

        const dateStr = this.localDateStr(date);
        this.historicalLoading.set(true);
        this.svc.getPrices(dateStr).subscribe({
            next: (rows) => {
                this.historicalLoading.set(false);
                const items: PricePoint[] = [];
                for (const r of rows) {
                    const rowDate = (r.priceDate as string).slice(0, 10);
                    const dt      = new Date(`${rowDate}T${String(r.priceHour).padStart(2, '0')}:00:00Z`);
                    if (this.localDateStr(dt) === dateStr) {
                        items.push({ label: `${String(dt.getHours()).padStart(2, '0')}:00`, price: r.priceKwh, isNow: false });
                    }
                }
                items.sort((a, b) => a.label.localeCompare(b.label));
                this.historicalItems.set(items);
            },
            error: (err) => {
                this.historicalLoading.set(false);
                this.errorMessage.set(err.error?.error || err.message || 'Fout bij ophalen historische prijzen');
            }
        });
    }

    private stats(rows: PricePoint[]) {
        if (!rows.length) return { avg: null, min: null, max: null };
        const prices = rows.map(r => r.price);
        return { avg: prices.reduce((s, v) => s + v, 0) / prices.length, min: Math.min(...prices), max: Math.max(...prices) };
    }

    private buildDataset(rows: PricePoint[]): any {
        if (!rows.length) return null;
        const prices = rows.map(r => r.price);
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        const colors = rows.map(r => r.isNow ? 'rgba(99, 102, 241, 0.9)' : this.priceColor(r.price, min, max));
        return {
            labels: rows.map(r => r.label),
            datasets: [{ data: prices, backgroundColor: colors, borderColor: colors, borderWidth: 1 }]
        };
    }

    private priceColor(price: number, min: number, max: number): string {
        const ratio = max === min ? 0.5 : (price - min) / (max - min);
        let r: number, g: number, b: number;
        if (ratio < 0.5) {
            const t = ratio * 2;
            r = Math.round(34  + t * (234 - 34));
            g = Math.round(197 + t * (179 - 197));
            b = Math.round(94  + t * (8   - 94));
        } else {
            const t = (ratio - 0.5) * 2;
            r = Math.round(234 + t * (239 - 234));
            g = Math.round(179 + t * (68  - 179));
            b = Math.round(8   + t * (68  - 8));
        }
        return `rgba(${r}, ${g}, ${b}, 0.85)`;
    }

    private localDateStr(d: Date): string {
        return d.toLocaleDateString('en-CA');
    }

    formatEur(val: number | null): string {
        if (val === null) return '—';
        return `€ ${val.toFixed(4)}`;
    }
}
