import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ChartModule } from 'primeng/chart';
import { TableModule } from 'primeng/table';
import { DownloadsComponent } from './downloads.component';

@NgModule({
    imports: [
        CommonModule, FormsModule, ChartModule, TableModule, UiModule, 
        RouterModule.forChild([{ path: '', component: DownloadsComponent }]),
    ],
    declarations: [DownloadsComponent]
})
export class DownloadsModule { }
