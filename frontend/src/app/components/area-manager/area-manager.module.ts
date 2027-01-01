import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { TableModule } from 'primeng/table';
import { AreaManagerComponent } from './area-manager.component';

@NgModule({
    declarations: [AreaManagerComponent],
    imports: [
        CommonModule,
        FormsModule,
        UiModule,
        DialogModule,
        TableModule,
    ],
    exports: [AreaManagerComponent]
})
export class AreaManagerModule {}
