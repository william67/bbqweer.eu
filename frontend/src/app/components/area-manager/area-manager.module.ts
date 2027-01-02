import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { SimpleTableComponent } from 'src/app/ui/simple-table.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AreaManagerComponent } from './area-manager.component';

@NgModule({
    declarations: [AreaManagerComponent],
    imports: [
        CommonModule,
        FormsModule,
        UiModule,
        SimpleTableComponent,
    ],
    exports: [AreaManagerComponent]
})
export class AreaManagerModule {}
