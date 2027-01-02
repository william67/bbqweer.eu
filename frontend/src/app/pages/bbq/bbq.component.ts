import { Component, OnInit, OnDestroy, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { ForecastService } from 'src/app/services/forecast.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { localDateTime } from 'src/app/utils/local-time.util';
import { BbqScore, BbqWindow, bbqScore, beaufort } from 'src/app/utils/bbq-score';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { DialogComponent } from '../../ui/dialog.component';
import { MatButton } from '@angular/material/button';
import { DecimalPipe } from '@angular/common';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl:       'assets/leaflet/marker-icon.png',
    iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
    shadowUrl:     'assets/leaflet/marker-shadow.png',
});

interface Location { label: string; lat: number; lon: number; }
interface Hour { time: string; feels: number; rain: number; wind: number; clouds: number; }
interface Evening extends BbqScore, BbqWindow {
    date: string;
    name: string;       // 'Vanavond', 'Morgenavond', 'Donderdagavond'
    shortName: string;  // 'do 17 dec'
    hours: Hour[];
}

// Same key as the forecast page: one chosen place for both
const LOCATION_KEY = 'forecast_location';
const DEFAULT_LOCATION: Location = { label: 'De Bilt', lat: 52.10, lon: 5.18 };
const DAYS = 7;

@Component({
    selector: 'app-bbq',
    templateUrl: './bbq.component.html',
    styleUrls: ['./bbq.component.css'],
    imports: [MatIcon, RouterLink, DialogComponent, MatButton, DecimalPipe]
})
export class BbqComponent implements OnInit, OnDestroy {
    private svc = inject(ForecastService);
    private storage = inject(LocalStorageService);
    private http = inject(HttpClient);


    readonly location = signal(DEFAULT_LOCATION);
    readonly evenings = signal<Evening[]>([]);
    // the first evening, until another one is chosen; back to the first with a new forecast
    readonly selected = linkedSignal<Evening | null>(() => this.evenings()[0] ?? null);
    readonly loading = signal(false);
    readonly locating = signal(false);
    readonly message = signal<string | null>(null);
    readonly briquettes = Array.from({ length: 10 }, (_, i) => i);
    readonly beaufort = beaufort;

    readonly mapDialogVisible = signal(false);
    private readonly pending = signal<Location>(DEFAULT_LOCATION);
    private map: L.Map | null = null;
    readonly mapEl = viewChild.required<ElementRef>('mapEl');
    private sub?: Subscription;

    ngOnInit() {
        let stored: Location | null = null;
        try { stored = JSON.parse(this.storage.getData(LOCATION_KEY) || 'null'); } catch {}
        if (stored) this.location.set(stored);
        this.load();
        if (!stored) this.useMyLocation();
    }

    ngOnDestroy() {
        this.sub?.unsubscribe();
        this.destroyMap();
    }

    useMyLocation() {
        if (!navigator.geolocation) { this.message.set('Je browser kan je plaats niet bepalen. Kies hem op de kaart.'); return; }
        this.locating.set(true);
        this.message.set(null);
        navigator.geolocation.getCurrentPosition(
            pos => {
                const lat = Math.round(pos.coords.latitude * 100) / 100;
                const lon = Math.round(pos.coords.longitude * 100) / 100;
                this.saveLocation(lat, lon);
            },
            () => {
                this.locating.set(false);
                this.message.set(`Je plaats is niet gedeeld, dit is ${this.location().label}. Kies je eigen plaats op de kaart.`);
            },
            { timeout: 10000, maximumAge: 600000 }
        );
    }

    openMap() {
        this.pending.set({ ...this.location() });
        this.mapDialogVisible.set(true);
    }

    onMapShow() { setTimeout(() => this.initMap()); }

    destroyMap() {
        this.map?.remove();
        this.map = null;
    }

    confirmMap() {
        this.mapDialogVisible.set(false);
        this.message.set(null);
        this.saveLocation(this.pending().lat, this.pending().lon);
    }

    private initMap() {
        if (this.map) return;
        const at: L.LatLngTuple = [this.pending().lat, this.pending().lon];
        this.map = L.map(this.mapEl().nativeElement, { center: at, zoom: 8 });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(this.map);
        const marker = L.marker(at, { draggable: true }).addTo(this.map);
        const pick = (p: L.LatLng) => {
            marker.setLatLng(p);
            this.pending.update(loc => ({ ...loc, lat: Math.round(p.lat * 1000) / 1000, lon: Math.round(p.lng * 1000) / 1000 }));
        };
        marker.on('dragend', () => pick(marker.getLatLng()));
        this.map.on('click', (e: L.LeafletMouseEvent) => pick(e.latlng));
    }

    // Looks up the place name, remembers the location and reloads
    private saveLocation(lat: number, lon: number) {
        const done = (label: string) => {
            this.locating.set(false);
            this.location.set({ label, lat, lon });
            this.storage.saveData(LOCATION_KEY, JSON.stringify(this.location()));
            this.load();
        };
        const fallback = `${lat}, ${lon}`;
        this.http.get<any>(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=nl`).subscribe({
            next: data => {
                const a = data.address ?? {};
                done(a.city || a.town || a.village || a.municipality || a.hamlet || fallback);
            },
            error: () => done(fallback)
        });
    }

    load() {
        this.sub?.unsubscribe();
        this.loading.set(true);
        this.sub = this.svc.getForecast(this.location().lat, this.location().lon).subscribe({
            next: data => {
                this.loading.set(false);
                this.evenings.set(this.toEvenings(data.hourly));
            },
            error: () => {
                this.loading.set(false);
                this.evenings.set([]);
            }
        });
    }

    private toEvenings(h: any): Evening[] {
        const byDate = new Map<string, Record<string, number>>();   // date -> local 'HH:mm' -> index
        h.time.forEach((t: string, i: number) => {
            const local = localDateTime(t);
            if (!byDate.has(local.date)) byDate.set(local.date, {});
            byDate.get(local.date)![local.time] = i;
        });

        const now = localDateTime(new Date().toISOString().slice(0, 16));
        const tomorrow = new Date(now.date + 'T12:00:00Z');
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        const tomorrowDate = tomorrow.toISOString().slice(0, 10);

        const evenings: Evening[] = [];
        for (const [date, at] of byDate) {
            // tonight's window is over after 19:00
            if (date < now.date || (date === now.date && now.time >= '19:00') || evenings.length === DAYS) continue;

            const idx = [at['17:00'], at['18:00'], at['19:00']];
            const fields = [h.apparent_temperature, h.precipitation, h.windspeed_10m, h.cloud_cover, h.weathercode];
            if (idx.some(i => i === undefined || fields.some(f => f[i] == null))) continue;

            // Open-Meteo precipitation is the sum of the hour before the timestamp: 17-19 is the 18:00 and 19:00 values
            const hours: Hour[] = [0, 1].map(k => ({
                time:   `${17 + k}–${18 + k} uur`,
                feels:  h.apparent_temperature[idx[k + 1]],
                rain:   h.precipitation[idx[k + 1]],
                wind:   h.windspeed_10m[idx[k + 1]],
                clouds: h.cloud_cover[idx[k + 1]],
            }));
            const w: BbqWindow = {
                rain:   hours[0].rain + hours[1].rain,
                feels:  idx.reduce((s, i) => s + h.apparent_temperature[i], 0) / idx.length,
                wind:   Math.max(...idx.map(i => h.windspeed_10m[i])),
                clouds: idx.reduce((s, i) => s + h.cloud_cover[i], 0) / idx.length,
                wmo:    Math.max(...idx.map(i => h.weathercode[i])),
            };

            const day = new Date(date + 'T12:00:00Z');
            const weekday = day.toLocaleDateString('nl-NL', { weekday: 'long' });
            evenings.push({
                ...w, ...bbqScore(w), date, hours,
                name: date === now.date ? 'Vanavond' : date === tomorrowDate ? 'Morgenavond'
                    : weekday[0].toUpperCase() + weekday.slice(1) + 'avond',
                shortName: day.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }),
            });
        }
        return evenings;
    }
}
