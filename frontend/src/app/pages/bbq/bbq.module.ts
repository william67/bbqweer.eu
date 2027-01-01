import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { BbqComponent } from './bbq.component';

@NgModule({
    imports: [
        CommonModule,
        RouterModule.forChild([{ path: '', component: BbqComponent }]),
        UiModule,
    ],
    declarations: [BbqComponent]
})
export class BbqModule { }
