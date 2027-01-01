import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EnergyPricesRoutingModule } from './energy-prices-routing.module';
import { EnergyPricesComponent } from './energy-prices.component';
import { ChartModule } from 'primeng/chart';
import { DatePickerModule } from 'primeng/datepicker';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        EnergyPricesRoutingModule,
        ChartModule,
        UiModule,
        DatePickerModule
    ],
    declarations: [EnergyPricesComponent]
})
export class EnergyPricesModule { }
