import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ChartModule } from 'primeng/chart';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { CheckboxModule } from 'primeng/checkbox';
import { DownloadsComponent } from './downloads.component';

@NgModule({
    imports: [
        CommonModule, FormsModule, ChartModule, TableModule, ButtonModule, SelectButtonModule, CheckboxModule,
        RouterModule.forChild([{ path: '', component: DownloadsComponent }]),
    ],
    declarations: [DownloadsComponent]
})
export class DownloadsModule { }
