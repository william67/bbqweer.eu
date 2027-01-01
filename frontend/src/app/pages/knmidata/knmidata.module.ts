import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { KnmiDataComponent } from './knmidata.component';
import { KnmiDataRoutingModule } from './knmidata-routing.module';
import { TableModule } from 'primeng/table';
import { MyKnmiTableComponent } from 'src/app/components/my-knmi-table/my-knmi-table.component';
import { MyKnmiChartjsComponent } from 'src/app/components/my-knmi-chartjs/my-knmi-chartjs.component';
@NgModule({
    imports: [
        CommonModule,
        KnmiDataRoutingModule,
        FormsModule,
        UiModule,
        TableModule,
        MyKnmiTableComponent,
        MyKnmiChartjsComponent
    ],
    declarations: [KnmiDataComponent]
})
export class KnmiDataModule { }
