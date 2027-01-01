import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SolarRoutingModule } from './solar-routing.module';
import { SolarComponent } from './solar.component';
import { ChartModule } from 'primeng/chart';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        SolarRoutingModule,
        ChartModule,
        UiModule,
        SelectModule,
        DatePickerModule,
        DialogModule,
    ],
    declarations: [SolarComponent]
})
export class SolarModule { }
