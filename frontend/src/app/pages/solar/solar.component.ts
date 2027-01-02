import { Component, OnInit, OnDestroy, ElementRef, inject, viewChild, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import * as L from 'leaflet';
import { SolarService, SolarConfig, SolarForecast, SolarDay, Inverter, InverterType, PanelArray, Station, BacktestResult, BacktestHour } from 'src/app/services/solar.service';
import { DecimalPipe } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { FormsModule } from '@angular/forms';
import { MatFormField, MatInput } from '@angular/material/input';
import { NumberDirective } from '../../ui/number.directive';
import { MatTooltip } from '@angular/material/tooltip';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ChartComponent } from '../../ui/chart.component';
import { SelectComponent } from '../../ui/select.component';
import { DatePickerComponent } from '../../ui/date-picker.component';
import { DialogComponent } from '../../ui/dialog.component';
import { CurrentLocationComponent } from 'src/app/components/current-location/current-location.component';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl:       'assets/leaflet/marker-icon.png',
    iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
    shadowUrl:     'assets/leaflet/marker-shadow.png',
});

const STORAGE_KEY      = 'solar_config_v3';
const LOCATION_KEY     = 'solar_location';
const BACKTEST_STN_KEY = 'solar_backtest_stn';

interface FullConfig {
    inverters:    Inverter[];
    lat:          number;
    lon:          number;
    lossInverter: number;
    lossWiring:   number;
    lossSoiling:  number;
    lossTemp:     number;
}

const DEFAULT: FullConfig = {
    inverters: [{
        name:   'Omvormer 1',
        type:   'string',
        maxAcW: 5000,
        arrays: [{ panels: 10, wp: 400, tilt: 35, azimuth: 0 }],
    }],
    lat:          52.09,
    lon:          5.18,
    lossInverter: 3,
    lossWiring:   2,
    lossSoiling:  2,
    lossTemp:     5,
};

const DEFAULT_ARRAY: PanelArray = { panels: 6, wp: 400, tilt: 35, azimuth: 0 };

@Component({
    selector: 'app-solar',
    templateUrl: './solar.component.html',
    styleUrls: ['./solar.component.scss'],
    imports: [MatButton, MatIcon, FormsModule, MatFormField, MatInput, NumberDirective, MatTooltip, MatProgressSpinner, ChartComponent, SelectComponent, DatePickerComponent, DialogComponent, DecimalPipe, CurrentLocationComponent]
})
export class SolarComponent implements OnInit, OnDestroy {
    private svc = inject(SolarService);
    private http = inject(HttpClient);


    readonly locationMapEl = viewChild.required<ElementRef>('locationMapEl');

    readonly cfg = signal<FullConfig>(this.cloneDefault());

    readonly loading = signal(false);
    readonly errorMessage = signal<string | null>(null);
    readonly result = signal<SolarForecast | null>(null);
    readonly selectedDayIndex = signal(0);

    readonly chartData = signal<any>(null);
    readonly chartOptions = signal<any>(null);

    expandedInverters: Record<number, boolean> = {};
    readonly lossExpanded = signal(false);

    readonly locationLabel = signal('');
    readonly mapDialogVisible = signal(false);
    readonly savingLocation = signal(false);
    pendingLat       = 0;
    pendingLng       = 0;

    private locMap:    L.Map    | null = null;
    private locMarker: L.Marker | null = null;

    // ── backtest ───────────────────────────────────────────────────────────────
    readonly stationOptions = signal<{ label: string; value: number }[]>([]);
    readonly backtestStn = signal(260);
    readonly backtestDate = signal<Date>((() => { const d = new Date(); d.setDate(d.getDate() - 1); return d; })());
    maxBacktestDate: Date = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d; })();
    readonly backtestExpanded = signal(false);
    readonly backtestLoading = signal(false);
    readonly backtestError = signal<string | null>(null);
    readonly backtestResult = signal<BacktestResult | null>(null);
    readonly backtestResultDate = signal<Date           | null>(null);
    readonly backtestChartData = signal<any>(null);
    readonly backtestChartOptions = signal<any>(null);

    isInverterExpanded(ii: number): boolean {
        return this.expandedInverters[ii] ?? false;
    }

    toggleInverter(ii: number) {
        this.expandedInverters[ii] = !this.isInverterExpanded(ii);
    }

    toggleLoss() {
        this.lossExpanded.set(!this.lossExpanded());
    }

    openLocationDialog() {
        this.pendingLat = this.cfg().lat;
        this.pendingLng = this.cfg().lon;
        this.mapDialogVisible.set(true);
    }

    useLocation(at: { lat: number; lng: number }) {
        this.pendingLat = Math.round(at.lat * 10000) / 10000;
        this.pendingLng = Math.round(at.lng * 10000) / 10000;
        this.locMarker?.setLatLng([this.pendingLat, this.pendingLng]);
        this.locMap?.setView([this.pendingLat, this.pendingLng], 11);
    }

    onLocationDialogShow() {
        setTimeout(() => this.initLocationMap());
    }

    onLocationDialogHide() {
        this.destroyLocationMap();
    }

    saveLocation() {
        this.savingLocation.set(true);
        const lat = this.pendingLat;
        const lon = this.pendingLng;
        this.http.get<any>(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=nl`
        ).subscribe({
            next: (data) => {
                const addr  = data.address;
                const label = addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || `${lat}, ${lon}`;
                this.applyLocation(lat, lon, label);
            },
            error: () => this.applyLocation(lat, lon, `${lat}, ${lon}`)
        });
    }

    private applyLocation(lat: number, lon: number, label: string) {
        this.cfg.update(c => ({ ...c, lat, lon }));
        this.locationLabel.set(label);
        localStorage.setItem(LOCATION_KEY, JSON.stringify({ label, lat, lon }));
        this.savingLocation.set(false);
        this.mapDialogVisible.set(false);
    }

    cancelLocation() {
        this.mapDialogVisible.set(false);
    }

    private initLocationMap() {
        if (this.locMap) return;
        this.locMap = L.map(this.locationMapEl().nativeElement, {
            center: [this.pendingLat, this.pendingLng],
            zoom: 11,
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19,
        }).addTo(this.locMap);
        this.locMarker = L.marker([this.pendingLat, this.pendingLng], { draggable: true }).addTo(this.locMap);
        this.locMarker.on('dragend', () => {
            const pos = this.locMarker!.getLatLng();
            this.pendingLat = Math.round(pos.lat * 10000) / 10000;
            this.pendingLng = Math.round(pos.lng * 10000) / 10000;
        });
        this.locMap.on('click', (e: L.LeafletMouseEvent) => {
            this.pendingLat = Math.round(e.latlng.lat * 10000) / 10000;
            this.pendingLng = Math.round(e.latlng.lng * 10000) / 10000;
            this.locMarker!.setLatLng(e.latlng);
        });
    }

    private destroyLocationMap() {
        if (this.locMap) { this.locMap.remove(); this.locMap = null; this.locMarker = null; }
    }

    ngOnDestroy() { this.destroyLocationMap(); }

    ngOnInit() {
        this.loadConfig();
        try {
            const stored = localStorage.getItem(LOCATION_KEY);
            if (stored) { this.locationLabel.set(JSON.parse(stored).label ?? ''); }
        } catch {}
        const savedStn = localStorage.getItem(BACKTEST_STN_KEY);
        if (savedStn) this.backtestStn.set(parseInt(savedStn, 10));
        this.calculate();
        this.loadStations();
    }

    private cloneDefault(): FullConfig {
        return {
            ...DEFAULT,
            inverters: DEFAULT.inverters.map(inv => ({
                ...inv,
                arrays: inv.arrays.map(a => ({ ...a })),
            })),
        };
    }

    // ── getters ────────────────────────────────────────────────────────────────

    get efficiency(): number {
        return (1 - this.cfg().lossInverter / 100)
             * (1 - this.cfg().lossWiring   / 100)
             * (1 - this.cfg().lossSoiling  / 100)
             * (1 - this.cfg().lossTemp     / 100);
    }

    get efficiencyPct(): string {
        return (this.efficiency * 100).toFixed(1) + '%';
    }

    get totalWp(): number {
        return this.cfg().inverters.reduce((s, inv) =>
            s + inv.arrays.reduce((as, a) => as + a.panels * a.wp, 0), 0);
    }

    get totalPanels(): number {
        return this.cfg().inverters.reduce((s, inv) =>
            s + inv.arrays.reduce((as, a) => as + a.panels, 0), 0);
    }

    get selectedDay(): SolarDay | null {
        return this.result()?.days[this.selectedDayIndex()] ?? null;
    }

    get dateLabel(): string {
        if (!this.selectedDay) return '';
        const d = new Date(this.selectedDay.date + 'T12:00:00');
        return d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
    }

    get peakW(): number {
        if (!this.selectedDay) return 0;
        return Math.max(...this.selectedDay.hourly.map(h => h.power_w));
    }

    get sunHours(): number {
        if (!this.selectedDay) return 0;
        return this.selectedDay.hourly.filter(h => h.energy_wh > 0).length;
    }

    // ── inverter helpers ───────────────────────────────────────────────────────

    invTotalWp(ii: number): number {
        return this.cfg().inverters[ii].arrays.reduce((s, a) => s + a.panels * a.wp, 0);
    }

    invTotalPanels(ii: number): number {
        return this.cfg().inverters[ii].arrays.reduce((s, a) => s + a.panels, 0);
    }

    setInverterType(ii: number, type: InverterType) {
        this.cfg().inverters[ii].type = type;
    }

    addInverter() {
        this.cfg().inverters = [...this.cfg().inverters, {
            name:   `Omvormer ${this.cfg().inverters.length + 1}`,
            type:   'string',
            maxAcW: 5000,
            arrays: [{ ...DEFAULT_ARRAY }],
        }];
    }

    removeInverter(ii: number) {
        if (this.cfg().inverters.length > 1) {
            this.cfg().inverters = this.cfg().inverters.filter((_, i) => i !== ii);
        }
    }

    addArray(ii: number) {
        const inv = this.cfg().inverters[ii];
        inv.arrays = [...inv.arrays, { ...DEFAULT_ARRAY }];
    }

    removeArray(ii: number, ai: number) {
        const inv = this.cfg().inverters[ii];
        if (inv.arrays.length > 1) {
            inv.arrays = inv.arrays.filter((_, i) => i !== ai);
        }
    }

    // ── day tabs ───────────────────────────────────────────────────────────────

    dayTabLabel(i: number): string {
        if (i === 0) return 'Vandaag';
        if (i === 1) return 'Morgen';
        return 'Overmorgen';
    }

    dayTabDate(dateStr: string): string {
        const d = new Date(dateStr + 'T12:00:00');
        return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
    }

    selectDay(i: number) {
        this.selectedDayIndex.set(i);
        const result = this.result();
        if (result) this.buildChart(result.days[i]);
    }

    // ── config persistence ─────────────────────────────────────────────────────

    loadConfig() {
        try {
            const v3 = localStorage.getItem(STORAGE_KEY);
            if (v3) { this.cfg.set({ ...DEFAULT, ...JSON.parse(v3) }); return; }

            // Migrate from solar_config_v2 (arrays + maxAcW at top level)
            const v2str = localStorage.getItem('solar_config_v2');
            if (v2str) {
                const v2 = JSON.parse(v2str);
                this.cfg.set({
                    ...DEFAULT,
                    lat:          v2.lat          ?? DEFAULT.lat,
                    lon:          v2.lon          ?? DEFAULT.lon,
                    lossInverter: v2.lossInverter ?? DEFAULT.lossInverter,
                    lossWiring:   v2.lossWiring   ?? DEFAULT.lossWiring,
                    lossSoiling:  v2.lossSoiling  ?? DEFAULT.lossSoiling,
                    lossTemp:     v2.lossTemp     ?? DEFAULT.lossTemp,
                    inverters: [{
                        name:   'Omvormer 1',
                        type:   'string' as InverterType,
                        maxAcW: v2.maxAcW ?? DEFAULT.inverters[0].maxAcW,
                        arrays: v2.arrays ?? DEFAULT.inverters[0].arrays,
                    }],
                });
            }
        } catch { /* use defaults */ }
    }

    saveConfig() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cfg()));
    }

    resetLossDefaults() {
        this.cfg().lossInverter = DEFAULT.lossInverter;
        this.cfg().lossWiring   = DEFAULT.lossWiring;
        this.cfg().lossSoiling  = DEFAULT.lossSoiling;
        this.cfg().lossTemp     = DEFAULT.lossTemp;
    }

    // ── calculate ──────────────────────────────────────────────────────────────

    calculate() {
        this.saveConfig();
        this.loading.set(true);
        this.errorMessage.set(null);

        const apiCfg: SolarConfig = {
            inverters:  this.cfg().inverters,
            lat:        this.cfg().lat,
            lon:        this.cfg().lon,
            efficiency: this.efficiency,
        };

        this.svc.getTomorrow(apiCfg).subscribe({
            next:  (data) => { this.loading.set(false); this.build(data); },
            error: (err)  => { this.loading.set(false); this.errorMessage.set(err.message || 'Fout bij ophalen voorspelling'); }
        });
    }

    private build(data: SolarForecast) {
        this.result.set(data);
        this.buildChart(data.days[this.selectedDayIndex()]);
    }

    private buildChart(day: SolarDay) {
        const activeHours = day.hourly.filter(h => h.energy_wh > 0);
        const maxWh = activeHours.length ? Math.max(...activeHours.map(h => h.energy_wh)) : 1;

        this.chartData.set({
            labels: day.hourly.map(h => `${String(h.hour).padStart(2, '0')}:00`),
            datasets: [{
                data:            day.hourly.map(h => h.energy_wh),
                backgroundColor: day.hourly.map(h => this.barColor(h.energy_wh, maxWh)),
                borderWidth:     1,
            }]
        });

        this.chartOptions.set({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx: any) => {
                            const h = day.hourly[ctx.dataIndex];
                            const lines = [`${ctx.raw} Wh`];
                            if (h.gti_wm2 != null)   lines.push(`Straling: ${h.gti_wm2} W/m²`);
                            if (h.cloud_pct != null)  lines.push(`Bewolking: ${h.cloud_pct}%`);
                            if (h.temp_c != null)     lines.push(`Temp: ${h.temp_c} °C`);
                            return lines;
                        }
                    }
                }
            },
            scales: {
                y: {
                    title: { display: true, text: 'Wh' },
                    ticks: { callback: (v: number) => v >= 1000 ? `${(v/1000).toFixed(1)} kWh` : `${v} Wh` }
                },
                x: { grid: { display: false } }
            }
        });
    }

    private barColor(wh: number, maxWh: number): string {
        if (wh <= 0 || maxWh <= 0) return 'rgba(100, 116, 139, 0.3)';
        const ratio = wh / maxWh;
        if (ratio < 0.3)  return 'rgba(234, 179, 8, 0.5)';
        if (ratio < 0.6)  return 'rgba(234, 179, 8, 0.75)';
        if (ratio < 0.85) return 'rgba(249, 115, 22, 0.85)';
        return 'rgba(234, 88, 12, 0.95)';
    }

    formatWh(wh: number): string {
        return wh >= 1000 ? `${(wh / 1000).toFixed(2)} kWh` : `${wh} Wh`;
    }

    // ── backtest ───────────────────────────────────────────────────────────────

    private loadStations() {
        this.svc.getStations().subscribe({
            next: (stations: Station[]) => {
                this.stationOptions.set(stations.map(s => ({
                    label: `${s.name} (${s.code})`,
                    value: s.code,
                })));
            },
            error: () => { /* non-critical, backtest still works if stations fail */ }
        });
    }

    toggleBacktest() {
        this.backtestExpanded.set(!this.backtestExpanded());
    }

    private localDateToUtcRange(d: Date): { from: string; to: string } {
        const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const end   = new Date(start.getTime() + 86400000);
        const fmt   = (dt: Date) => dt.toISOString().slice(0, 19);
        return { from: fmt(start), to: fmt(end) };
    }

    runBacktest() {
        localStorage.setItem(BACKTEST_STN_KEY, String(this.backtestStn()));
        this.backtestLoading.set(true);
        this.backtestError.set(null);
        this.backtestResultDate.set(this.backtestDate());

        const cfg: SolarConfig = {
            inverters:  this.cfg().inverters,
            efficiency: this.efficiency,
            lat:        this.cfg().lat,
            lon:        this.cfg().lon,
        };
        const { from, to } = this.localDateToUtcRange(this.backtestDate());

        this.svc.getBacktest(cfg, this.backtestStn(), from, to).subscribe({
            next: (result: BacktestResult) => {
                this.backtestLoading.set(false);
                this.backtestResult.set(result);
                this.buildBacktestChart(result);
            },
            error: (err: any) => {
                this.backtestLoading.set(false);
                this.backtestResult.set(null);
                this.backtestChartData.set(null);
                this.backtestError.set(err.status === 404
                    ? 'Geen data beschikbaar voor deze datum.'
                    : err.error?.error || err.message || 'Fout bij ophalen historische data');
            }
        });
    }

    get backtestPeakW(): number {
        const result = this.backtestResult();
        return result ? Math.max(...result.hourly.map(h => h.power_w)) : 0;
    }

    get backtestSunHours(): number {
        return this.backtestResult()?.hourly.filter(h => h.energy_wh > 0).length ?? 0;
    }

    get backtestDateLabel(): string {
        const d = this.backtestResultDate() ?? this.backtestDate();
        return d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    get backtestTzLabel(): string {
        const dt = this.backtestResult()?.hourly?.find(h => h.datum_tijd_van)?.datum_tijd_van;
        if (!dt) return '';
        const offset = -new Date(dt).getTimezoneOffset();
        return offset === 120 ? 'CEST (UTC+2)' : offset === 60 ? 'CET (UTC+1)' : `UTC+${offset / 60}`;
    }

    backtestFmtTime(datumTijdVan: string): string {
        return new Date(datumTijdVan).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', hour12: false });
    }

    backtestFmtInterval(van: string, tot: string): string {
        const fmt = (s: string) => new Date(s).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', hour12: false });
        return `${fmt(van)} – ${fmt(tot)}`;
    }

    private buildBacktestChart(result: BacktestResult) {
        const activeHours = result.hourly.filter(h => h.energy_wh > 0);
        const maxWh = activeHours.length ? Math.max(...activeHours.map(h => h.energy_wh)) : 1;

        this.backtestChartData.set({
            labels: result.hourly.map(h => new Date(h.datum_tijd_van).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', hour12: false })),
            datasets: [{
                data:            result.hourly.map(h => h.energy_wh),
                backgroundColor: result.hourly.map(h => this.barColor(h.energy_wh, maxWh)),
                borderWidth:     1,
            }]
        });

        this.backtestChartOptions.set({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items: any[]) => {
                            const h = result.hourly[items[0].dataIndex] as BacktestHour;
                            return this.backtestFmtInterval(h.datum_tijd_van, h.datum_tijd_tot);
                        },
                        label: (ctx: any) => {
                            const h = result.hourly[ctx.dataIndex] as BacktestHour;
                            const lines = [`${ctx.raw} Wh`];
                            if (h.gti_wm2 != null) lines.push(`GTI: ${h.gti_wm2} W/m²`);
                            if (h.ghi_wm2 != null) lines.push(`GHI: ${h.ghi_wm2} W/m²`);
                            if (h.cloud_pct != null) lines.push(`Bewolking: ${h.cloud_pct}%`);
                            if (h.temp_c   != null) lines.push(`Temp: ${h.temp_c} °C`);
                            return lines;
                        }
                    }
                }
            },
            scales: {
                y: {
                    title: { display: true, text: 'Wh' },
                    ticks: { callback: (v: number) => v >= 1000 ? `${(v/1000).toFixed(1)} kWh` : `${v} Wh` }
                },
                x: { grid: { display: false } }
            }
        });
    }
}
