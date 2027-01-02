import { Routes } from '@angular/router';
import { AppLayoutComponent } from './layout/app.layout.component';

export const routes: Routes = [
    {
        path: '',
        component: AppLayoutComponent,
        children: [
            { path: '', redirectTo: 'bbq', pathMatch: 'full' },
            { path: 'downloads',     loadComponent: () => import('./pages/downloads/downloads.component').then(m => m.DownloadsComponent) },
            { path: 'bbq',           loadComponent: () => import('./pages/bbq/bbq.component').then(m => m.BbqComponent) },
            { path: 'knmidata',      loadComponent: () => import('./pages/knmidata/knmidata.component').then(m => m.KnmiDataComponent) },
            { path: 'weathercharts', loadComponent: () => import('./pages/weathercharts/weathercharts.component').then(m => m.WeatherChartsComponent) },
            { path: 'rainradar',     loadComponent: () => import('./pages/rainradar/rainradar.component').then(m => m.RainRadarMapComponent) },
            { path: 'planetarium',   loadComponent: () => import('./pages/planetarium/planetarium.component').then(m => m.PlanetariumComponent) },
            { path: 'energy-prices', loadComponent: () => import('./pages/energy-prices/energy-prices.component').then(m => m.EnergyPricesComponent) },
            { path: 'solar',         loadComponent: () => import('./pages/solar/solar.component').then(m => m.SolarComponent) },
            { path: 'forecast',      loadComponent: () => import('./pages/forecast/forecast.component').then(m => m.ForecastComponent) },
            { path: 'lightning',     loadComponent: () => import('./pages/lightning/lightning.component').then(m => m.LightningComponent) },
            { path: 'file-alerts',   loadComponent: () => import('./pages/file-alerts/file-alerts.component').then(m => m.FileAlertsComponent) }
        ]
    },
    { path: '**', redirectTo: 'bbq' }
];
