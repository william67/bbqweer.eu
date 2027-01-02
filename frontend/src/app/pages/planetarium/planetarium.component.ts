import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { MyPlanetariumComponent } from '../../components/my-planetarium/my-planetarium.component';

@Component({
    selector: 'app-planetarium',
    templateUrl: './planetarium.component.html',
    styleUrls: ['./planetarium.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MyPlanetariumComponent]
})
export class PlanetariumComponent implements OnInit, OnDestroy {
    private layoutContent!: HTMLElement | null;

    ngOnInit(): void {
        this.layoutContent = document.querySelector('.layout-content');
        if (this.layoutContent) {
            this.layoutContent.style.position = 'relative';
            this.layoutContent.style.padding  = '0';
        }
    }

    ngOnDestroy(): void {
        if (this.layoutContent) {
            this.layoutContent.style.position = '';
            this.layoutContent.style.padding  = '';
        }
    }
}
