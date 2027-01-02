import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { SimpleTableComponent } from 'src/app/ui/simple-table.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ChartComponent } from 'src/app/ui/chart.component';
import { DownloadsComponent } from './downloads.component';

@NgModule({
    imports: [
        CommonModule, FormsModule, ChartComponent, SimpleTableComponent, UiModule, 
        RouterModule.forChild([{ path: '', component: DownloadsComponent }]),
    ],
    declarations: [DownloadsComponent]
})
export class DownloadsModule { }
