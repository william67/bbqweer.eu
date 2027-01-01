import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { DialogModule } from 'primeng/dialog';
import { MyMapSettingsComponent } from 'src/app/components/my-map-settings/my-map-settings.component';
import { WeatherChartsRoutingModule } from './weathercharts-routing.module';
import { WeatherChartsComponent } from './weathercharts.component';

@NgModule({
    declarations: [WeatherChartsComponent],
    imports: [CommonModule, FormsModule, WeatherChartsRoutingModule, UiModule, SelectModule, DialogModule, MyMapSettingsComponent]
})
export class WeatherChartsModule {}
