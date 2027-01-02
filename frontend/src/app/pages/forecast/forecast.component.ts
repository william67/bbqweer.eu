import { Component, OnInit, OnDestroy, ElementRef, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { HttpClient } from '@angular/common/http';
import { ForecastService } from 'src/app/services/forecast.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { WeatherChartSeries } from 'src/app/components/my-weather-chart/my-weather-chart.component';
import { localDateTime } from 'src/app/utils/local-time.util';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { SimpleTableComponent } from '../../ui/simple-table.component';
import { MatTooltip } from '@angular/material/tooltip';
import { DialogComponent } from '../../ui/dialog.component';
import { MyWeatherChartComponent } from '../../components/my-weather-chart/my-weather-chart.component';
import { DecimalPipe } from '@angular/common';
import { CurrentLocationComponent } from 'src/app/components/current-location/current-location.component';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl:       'assets/leaflet/marker-icon.png',
    iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
    shadowUrl:     'assets/leaflet/marker-shadow.png',
});

const WMO_LABELS: Record<number, string> = {
    0: 'Helder', 1: 'Overwegend helder', 2: 'Deels bewolkt', 3: 'Bewolkt',
    45: 'Mist', 48: 'IJsmist',
    51: 'Lichte motregen', 53: 'Motregen', 55: 'Zware motregen',
    61: 'Lichte regen', 63: 'Regen', 65: 'Zware regen',
    71: 'Lichte sneeuw', 73: 'Sneeuw', 75: 'Zware sneeuw', 77: 'Sneeuwkorrels',
    80: 'Lichte buien', 81: 'Buien', 82: 'Zware buien',
    85: 'Sneeuwbuien', 86: 'Zware sneeuwbuien',
    95: 'Onweer', 96: 'Onweer met hagel', 99: 'Onweer met zware hagel'
};

const WMO_ICON: Record<number, string> = {
    0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️',
    45: '🌫️', 48: '🌫️',
    51: '🌦️', 53: '🌦️', 55: '🌧️',
    61: '🌧️', 63: '🌧️', 65: '🌧️',
    71: '🌨️', 73: '🌨️', 75: '❄️', 77: '❄️',
    80: '🌦️', 81: '🌧️', 82: '⛈️',
    85: '🌨️', 86: '❄️',
    95: '⛈️', 96: '⛈️', 99: '⛈️'
};

export const LOCATIONS = [
    { label: 'De Bilt',      lat: 52.10, lon: 5.18  },
    { label: 'Amsterdam',    lat: 52.37, lon: 4.90  },
    { label: 'Rotterdam',    lat: 51.92, lon: 4.48  },
    { label: 'Den Haag',     lat: 52.07, lon: 4.30  },
    { label: 'Utrecht',      lat: 52.09, lon: 5.12  },
    { label: 'Eindhoven',    lat: 51.44, lon: 5.48  },
    { label: 'Groningen',    lat: 53.22, lon: 6.57  },
    { label: 'Maastricht',   lat: 50.85, lon: 5.69  },
    { label: 'Vlissingen',   lat: 51.44, lon: 3.57  },
    { label: 'Den Helder',   lat: 52.96, lon: 4.76  },
];

const FORECAST_LOCATION_KEY = 'forecast_location';

// Parameters of the table that open a chart over the whole forecast period when clicked
const FORECAST_CHARTS: Record<string, { label: string; unit: string; bar?: boolean; ref?: number; fields: { field: string; label: string; color: string }[] }> = {
    temp:      { label: 'Temperatuur',   unit: '°C',   fields: [{ field: 'temp',      label: 'Temp',        color: '#ef4444' }] },
    temp850:   { label: '850hPa',        unit: '°C',   fields: [{ field: 'temp850',   label: '850hPa',      color: '#f97316' }] },
    temp500:   { label: '500hPa',        unit: '°C',   fields: [{ field: 'temp500',   label: '500hPa',      color: '#6366f1' }] },
    humidity:  { label: 'Vochtigheid',   unit: '%',    fields: [{ field: 'humidity',  label: 'Vochtigheid', color: '#14b8a6' }] },
    pressure:  { label: 'Druk',          unit: 'hPa',  fields: [{ field: 'pressure',  label: 'Druk',        color: '#64748b' }] },
    wind:      { label: 'Wind',          unit: 'km/h', ref: 75, fields: [{ field: 'wind', label: 'Wind', color: '#3b82f6' }, { field: 'gust', label: 'Windstoten', color: '#f97316' }] },
    gust:      { label: 'Windstoten',    unit: 'km/h', ref: 75, fields: [{ field: 'gust', label: 'Windstoten', color: '#f97316' }] },
    precip:    { label: 'Neerslag',      unit: 'mm',   bar: true, fields: [{ field: 'precip', label: 'Neerslag', color: '#3b82f6' }] },
    snow:      { label: 'Sneeuw',        unit: 'cm',   bar: true, fields: [{ field: 'snow',   label: 'Sneeuw',   color: '#93c5fd' }] },
    clouds:    { label: 'Bewolking',     unit: '%',    fields: [{ field: 'clouds',    label: 'Bewolking',   color: '#94a3b8' }] },
    radiation: { label: 'Straling',      unit: 'W/m²', fields: [{ field: 'radiation', label: 'Straling',    color: '#f59e0b' }] },
};

@Component({
    selector: 'app-forecast',
    templateUrl: './forecast.component.html',
    styleUrls: ['./forecast.component.css'],
    imports: [MatButton, MatIcon, SimpleTableComponent, MatTooltip, DialogComponent, MyWeatherChartComponent, DecimalPipe, CurrentLocationComponent]
})
export class ForecastComponent implements OnInit, OnDestroy {
    private svc = inject(ForecastService);
    private localStorage = inject(LocalStorageService);
    private http = inject(HttpClient);


    readonly selectedLocation = signal(LOCATIONS[0]);

    readonly loading      = signal(false);
    readonly errorMessage = signal<string | null>(null);

    private readonly hours = signal<any[]>([]);
    readonly days = computed(() => {
        const byDay: Record<string, any[]> = {};
        for (const row of this.hours()) (byDay[row.date] ??= []).push(row);
        return Object.entries(byDay).map(([date, rows]) => ({
            date,
            dateLabel: new Date(date).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }),
            tempMin:   Math.min(...rows.map((r: any) => r.temp)),
            tempMax:   Math.max(...rows.map((r: any) => r.temp)),
            precipSum: rows.reduce((s: number, r: any) => s + r.precip, 0),
            wmoIcon:   rows[Math.floor(rows.length / 2)].wmoIcon,
            wmoLabel:  rows[Math.floor(rows.length / 2)].wmoLabel,
        }));
    });
    // the first day, until another one is chosen; back to the first with a new forecast
    readonly selectedDay = linkedSignal<string | null>(() => this.days()[0]?.date ?? null);
    readonly filteredHours = computed(() => {
        const day = this.selectedDay();
        return day ? this.hours().filter(h => h.date === day) : this.hours();
    });

    readonly mapDialogVisible = signal(false);
    readonly pendingLocation  = signal({ ...LOCATIONS[0] });
    readonly savingLocation   = signal(false);
    private map: L.Map | null = null;
    private marker: L.Marker | null = null;
    readonly mapEl = viewChild.required<ElementRef>('mapEl');

    ngOnInit() {
        const stored = this.localStorage.getData(FORECAST_LOCATION_KEY);
        if (stored) {
            try {
                const loc = JSON.parse(stored);
                const preset = LOCATIONS.find(l => l.lat === loc.lat && l.lon === loc.lon);
                this.selectedLocation.set(preset ?? loc);
            } catch {}
        }
        this.load();
    }

    ngOnDestroy() {
        this.destroyMap();
    }

    load() {
        this.loading.set(true);
        this.errorMessage.set(null);
        this.svc.getForecast(this.selectedLocation().lat, this.selectedLocation().lon).subscribe({
            next:  (data: any) => { this.loading.set(false); this.hours.set(this.toHours(data)); },
            error: (err: any)  => { this.loading.set(false); this.errorMessage.set(err.message || 'Fout bij ophalen weersverwachting'); }
        });
    }

    openMapDialog() {
        this.pendingLocation.set({ ...this.selectedLocation() });
        this.mapDialogVisible.set(true);
    }

    onMapDialogShow() {
        setTimeout(() => this.initMap());
    }

    onMapDialogHide() {
        this.destroyMap();
    }

    useLocation(at: { lat: number; lng: number }) {
        const lat = Math.round(at.lat * 1000) / 1000;
        const lon = Math.round(at.lng * 1000) / 1000;
        this.pendingLocation.update(loc => ({ ...loc, lat, lon }));
        this.marker?.setLatLng([lat, lon]);
        this.map?.setView([lat, lon], 11);
    }

    saveLocation() {
        this.savingLocation.set(true);
        const { lat, lon } = this.pendingLocation();
        this.http.get<any>(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=nl`
        ).subscribe({
            next: (data) => {
                const addr = data.address;
                const label = addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || `${lat}, ${lon}`;
                this.applyLocation({ label, lat, lon });
            },
            error: () => this.applyLocation({ label: `${lat}, ${lon}`, lat, lon })
        });
    }

    private applyLocation(loc: { label: string; lat: number; lon: number }) {
        this.selectedLocation.set(loc);
        this.localStorage.saveData(FORECAST_LOCATION_KEY, JSON.stringify(loc));
        this.savingLocation.set(false);
        this.mapDialogVisible.set(false);
        this.load();
    }

    cancelMap() {
        this.mapDialogVisible.set(false);
    }

    private initMap() {
        if (this.map) return;
        this.map = L.map(this.mapEl().nativeElement, {
            center: [this.pendingLocation().lat, this.pendingLocation().lon],
            zoom: 8
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(this.map);
        this.marker = L.marker([this.pendingLocation().lat, this.pendingLocation().lon], { draggable: true }).addTo(this.map);
        this.marker.on('dragend', () => {
            const pos = this.marker!.getLatLng();
            const lat = Math.round(pos.lat * 1000) / 1000;
            const lon = Math.round(pos.lng * 1000) / 1000;
            this.pendingLocation.update(loc => ({ ...loc, lat, lon }));
        });
        this.map.on('click', (e: L.LeafletMouseEvent) => {
            const lat = Math.round(e.latlng.lat * 1000) / 1000;
            const lon = Math.round(e.latlng.lng * 1000) / 1000;
            this.pendingLocation.update(loc => ({ ...loc, lat, lon }));
            this.marker!.setLatLng([lat, lon]);
        });
    }

    private destroyMap() {
        if (this.map) { this.map.remove(); this.map = null; this.marker = null; }
    }

    private toHours(data: any): any[] {
        const h = data.hourly;
        const all: any[] = h.time.map((t: string, i: number) => { const lt = localDateTime(t); return ({
            time:       t,
            date:       lt.date,
            timeLabel:  lt.time,
            temp:       h.temperature_2m[i],
            precip:     h.precipitation[i],
            wind:       h.windspeed_10m[i],
            windDir:    h.winddirection_10m[i],
            wmo:        h.weathercode[i],
            wmoLabel:   WMO_LABELS[h.weathercode[i]] ?? String(h.weathercode[i]),
            wmoIcon:    WMO_ICON[h.weathercode[i]] ?? '❓',
            clouds:     h.cloud_cover[i],
            radiation:  Math.round(h.global_tilted_irradiance[i]),
            humidity:   h.relativehumidity_2m[i],
            pressure:   h.pressure_msl[i],
            snow:       h.snowfall[i],
            gust:       h.wind_gusts_10m[i],
            temp850:    h.temperature_850hPa[i],
            temp500:    h.temperature_500hPa[i],
        }); });

        // from today (local) up to 10 local days: the UTC request also holds yesterday's hours and a short eleventh day
        const today = localDateTime(new Date().toISOString().slice(0, 16)).date;
        const dates = [...new Set<string>(all.map(r => r.date))].filter(d => d >= today).slice(0, 10);
        return all.filter(r => dates.includes(r.date));
    }

    // chart of one table parameter over all hours of the forecast, the selected day shaded
    readonly chartVisible = signal(false);
    readonly chart = signal<{ title: string; unit: string; times: string[]; series: WeatherChartSeries[]; refLine: { value: number; label: string } | null } | null>(null);

    openChart(key: string): void {
        const def = FORECAST_CHARTS[key];
        const hours = this.hours();
        if (!def || hours.length === 0) return;
        this.chart.set({
            title: `${def.label} (${def.unit})`,
            unit: def.unit,
            times: hours.map(h => h.time),
            series: def.fields.map(f => ({
                label: f.label, color: f.color, type: def.bar ? 'bar' : 'line',
                data: hours.map(h => (h[f.field] ?? null) as number | null)
            })),
            refLine: def.ref ? { value: def.ref, label: def.ref + ' km/h' } : null,
        });
        this.chartVisible.set(true);
    }

    windDirLabel(deg: number): string {
        const dirs = ['N','NO','O','ZO','Z','ZW','W','NW'];
        return dirs[Math.round(deg / 45) % 8];
    }

    tempColor(temp: number): string {
        if (temp <= 0)  return '#93c5fd';
        if (temp <= 10) return '#6ee7b7';
        if (temp <= 20) return '#fde68a';
        if (temp <= 30) return '#f97316';
        return '#ef4444';
    }
}
