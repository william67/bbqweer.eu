import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { SimpleTableComponent } from 'src/app/ui/simple-table.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FileAlertsRoutingModule } from './file-alerts-routing.module';
import { FileAlertsComponent } from './file-alerts.component';
import { AreaManagerModule } from 'src/app/components/area-manager/area-manager.module';

@NgModule({
    declarations: [FileAlertsComponent],
    imports: [
        CommonModule,
        FormsModule,
        FileAlertsRoutingModule,
        UiModule,
        SimpleTableComponent,
        AreaManagerModule,
    ]
})
export class FileAlertsModule {}
