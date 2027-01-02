import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, retry, throwError, timer } from 'rxjs';

const RETRY_DELAY_MS = 3000;

const BASE = 'https://api.open-meteo.com/v1/forecast';

const PARAMS = [
    'temperature_2m', 'precipitation', 'windspeed_10m', 'winddirection_10m', 'wind_gusts_10m',
    'weathercode', 'cloud_cover', 'relativehumidity_2m', 'pressure_msl', 'snowfall',
    'global_tilted_irradiance', 'apparent_temperature', 'temperature_850hPa', 'temperature_500hPa'
].join(',');

@Injectable({ providedIn: 'root' })
export class ForecastService {
    private http = inject(HttpClient);


    getForecast(lat: number, lon: number): Observable<any> {
        return this.http.get<any>(BASE, { params: {
            latitude:      lat,
            longitude:     lon,
            hourly:        PARAMS,
            models:        'knmi_seamless',
            forecast_days: 11,
            past_days:     1,   // UTC day starts at 02:00 local; the extra day gives today's first hours, the component trims to 10 local days
            tilt:          0,
            azimuth:       0,
            timezone:      'UTC'
        }}).pipe(
            // Open-Meteo answers 503 now and then (mostly around :00 and :30): try a 429, 5xx or network error (status 0) once more
            retry({
                count: 1,
                delay: (err: HttpErrorResponse) => err.status === 0 || err.status === 429 || err.status >= 500
                    ? timer(RETRY_DELAY_MS)
                    : throwError(() => err),
            })
        );
    }
}
