import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AppLayoutComponent } from './layout/app.layout.component';

const routes: Routes = [
    {
        path: '',
        component: AppLayoutComponent,
        children: [
            { path: '', redirectTo: 'bbq', pathMatch: 'full' },
            {
                path: 'downloads',
                loadChildren: () => import('./pages/downloads/downloads.module').then(m => m.DownloadsModule)
            },
            {
                path: 'bbq',
                loadChildren: () => import('./pages/bbq/bbq.module').then(m => m.BbqModule)
            },
            {
                path: 'knmidata',
                loadChildren: () => import('./pages/knmidata/knmidata.module').then(m => m.KnmiDataModule)
            },
            {
                path: 'weathercharts',
                loadChildren: () => import('./pages/weathercharts/weathercharts.module').then(m => m.WeatherChartsModule)
            },
            {
                path: 'rainradar',
                loadChildren: () => import('./pages/rainradar/rainradar.module').then(m => m.RainRadarMapModule)
            },
            {
                path: 'planetarium',
                loadChildren: () => import('./pages/planetarium/planetarium.module').then(m => m.PlanetariumModule)
            },
            {
                path: 'energy-prices',
                loadChildren: () => import('./pages/energy-prices/energy-prices.module').then(m => m.EnergyPricesModule)
            },
            {
                path: 'solar',
                loadChildren: () => import('./pages/solar/solar.module').then(m => m.SolarModule)
            },
            {
                path: 'forecast',
                loadChildren: () => import('./pages/forecast/forecast.module').then(m => m.ForecastModule)
            },
            {
                path: 'lightning',
                loadChildren: () => import('./pages/lightning/lightning.module').then(m => m.LightningModule)
            },
            {
                path: 'file-alerts',
                loadChildren: () => import('./pages/file-alerts/file-alerts.module').then(m => m.FileAlertsModule)
            }
        ]
    },
    { path: '**', redirectTo: 'bbq' }
];

@NgModule({
    imports: [RouterModule.forRoot(routes, { useHash: true })],
    exports: [RouterModule]
})
export class AppRoutingModule {}
