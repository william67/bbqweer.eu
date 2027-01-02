import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { LightningService } from '../services/lightning.service';
import { AuthService } from '../services/auth.service';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { AppLoginComponent } from '../components/login/app.login.component';

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [RouterLink, RouterLinkActive, MatIcon, MatTooltip, AppLoginComponent]
})
export class AppTopbarComponent implements OnInit, OnDestroy {
    private lightningSvc = inject(LightningService);
    authService = inject(AuthService);
    private router = inject(Router);


    lightningActive = 0;
    lightningTotal  = 0;
    menuOpen = false;
    private sub?: Subscription;
    private navSub?: Subscription;

    ngOnInit(): void {
        // also closes the menu on the back button
        this.navSub = this.router.events.pipe(filter(e => e instanceof NavigationStart))
            .subscribe(() => this.menuOpen = false);
        this.sub = this.lightningSvc.lightningIndex$.subscribe(data => {
            this.lightningActive = data?.ceActive ?? 0;
            this.lightningTotal  = data?.ceTotal  ?? 0;
        });
    }

    ngOnDestroy(): void { this.sub?.unsubscribe(); this.navSub?.unsubscribe(); }
}
