import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LightningRoutingModule } from './lightning-routing.module';
import { LightningComponent } from './lightning.component';
import { AreaManagerModule } from 'src/app/components/area-manager/area-manager.module';

@NgModule({
    declarations: [LightningComponent],
    imports: [CommonModule, LightningRoutingModule, UiModule, AreaManagerModule]
})
export class LightningModule {}
