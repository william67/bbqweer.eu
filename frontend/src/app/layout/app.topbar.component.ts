import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { LightningService } from '../services/lightning.service';
import { AuthService } from '../services/auth.service';

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppTopbarComponent implements OnInit, OnDestroy {

    lightningActive = 0;
    lightningTotal  = 0;
    menuOpen = false;
    private sub?: Subscription;
    private navSub?: Subscription;

    constructor(private lightningSvc: LightningService, public authService: AuthService, private router: Router) {}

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
