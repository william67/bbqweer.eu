import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RainRadarMapRoutingModule } from './rainradar-routing.module';
import { RainRadarMapComponent } from './rainradar.component';
import { DatePickerComponent } from 'src/app/ui/date-picker.component';
import { MyMapSettingsComponent } from 'src/app/components/my-map-settings/my-map-settings.component';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        RainRadarMapRoutingModule,
        UiModule,
        DatePickerComponent,
        MyMapSettingsComponent
    ],
    declarations: [RainRadarMapComponent]
})
export class RainRadarMapModule { }
