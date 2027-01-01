import { NgModule } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSliderModule } from '@angular/material/slider';
import { NumberDirective } from './number.directive';

const UI = [
    MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatInputModule,
    MatProgressBarModule, MatProgressSpinnerModule, MatSliderModule, NumberDirective,
];

// The Material parts and own helpers that templates use, in one import
@NgModule({ imports: UI, exports: UI })
export class UiModule {}
