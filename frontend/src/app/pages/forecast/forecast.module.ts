import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { SimpleTableComponent } from 'src/app/ui/simple-table.component';
import { CommonModule } from '@angular/common';
import { ForecastRoutingModule } from './forecast-routing.module';
import { ForecastComponent } from './forecast.component';
import { MyWeatherChartComponent } from 'src/app/components/my-weather-chart/my-weather-chart.component';

@NgModule({
    imports: [
        CommonModule,
        ForecastRoutingModule,
        UiModule,
        SimpleTableComponent,
        MyWeatherChartComponent,
    ],
    declarations: [ForecastComponent]
})
export class ForecastModule { }
