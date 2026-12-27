import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { BbqComponent } from './bbq.component';

@NgModule({
    imports: [
        CommonModule,
        RouterModule.forChild([{ path: '', component: BbqComponent }]),
        ButtonModule,
        DialogModule,
    ],
    declarations: [BbqComponent]
})
export class BbqModule { }
