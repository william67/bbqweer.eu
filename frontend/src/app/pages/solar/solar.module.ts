import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SolarRoutingModule } from './solar-routing.module';
import { SolarComponent } from './solar.component';
import { ChartComponent } from 'src/app/ui/chart.component';
import { SelectModule } from 'primeng/select';
import { DatePickerComponent } from 'src/app/ui/date-picker.component';
import { DialogModule } from 'primeng/dialog';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        SolarRoutingModule,
        ChartComponent,
        UiModule,
        SelectModule,
        DatePickerComponent,
        DialogModule,
    ],
    declarations: [SolarComponent]
})
export class SolarModule { }
