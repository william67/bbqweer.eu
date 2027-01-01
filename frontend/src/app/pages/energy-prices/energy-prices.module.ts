import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EnergyPricesRoutingModule } from './energy-prices-routing.module';
import { EnergyPricesComponent } from './energy-prices.component';
import { ChartComponent } from 'src/app/ui/chart.component';
import { DatePickerComponent } from 'src/app/ui/date-picker.component';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        EnergyPricesRoutingModule,
        ChartComponent,
        UiModule,
        DatePickerComponent
    ],
    declarations: [EnergyPricesComponent]
})
export class EnergyPricesModule { }
