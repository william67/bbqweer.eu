import { Component, computed, inject, signal } from '@angular/core';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AppUpdateService } from '../services/app-update.service';
import { LightningService } from '../services/lightning.service';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { AppLoginComponent } from '../components/login/app.login.component';

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
    imports: [RouterLink, RouterLinkActive, MatIcon, MatTooltip, AppLoginComponent]
})
export class AppTopbarComponent {
    readonly updateService = inject(AppUpdateService);
    readonly buildTime = environment.buildTime;
    private readonly index = toSignal(inject(LightningService).lightningIndex$);
    readonly lightningActive = computed(() => this.index()?.ceActive ?? 0);
    readonly lightningTotal  = computed(() => this.index()?.ceTotal  ?? 0);
    readonly menuOpen = signal(false);

    constructor() {
        // also closes the menu on the back button
        inject(Router).events.pipe(filter(e => e instanceof NavigationStart), takeUntilDestroyed())
            .subscribe(() => this.menuOpen.set(false));
    }
}
