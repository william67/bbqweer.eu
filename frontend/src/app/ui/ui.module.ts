import { NgModule } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSliderModule } from '@angular/material/slider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DialogComponent } from './dialog.component';
import { NumberDirective } from './number.directive';
import { SelectComponent } from './select.component';

const UI = [
    MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatDividerModule, MatIconModule, MatInputModule, MatMenuModule,
    MatProgressBarModule, MatProgressSpinnerModule, MatSliderModule, MatTooltipModule,
    DialogComponent, NumberDirective, SelectComponent,
];

// The Material parts and own helpers that templates use, in one import
@NgModule({ imports: UI, exports: UI })
export class UiModule {}
