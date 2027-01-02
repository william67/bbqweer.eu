import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, inject, viewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { MenuItem } from 'src/app/ui/menu-item';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/services/auth.service';
import { MessageServiceWrapper } from 'src/app/services/message.service';
import { ServerTasksComponent } from '../server-tasks/server-tasks.component';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { DialogComponent } from '../../ui/dialog.component';
import { MatFormField, MatInput } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';

@Component({
    selector: 'app-login',
    templateUrl: './app.login.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatMenu, MatDivider, MatMenuItem, MatIcon, MatMenuTrigger, DialogComponent, MatFormField, MatInput, FormsModule, MatButton, ServerTasksComponent]
})
export class AppLoginComponent implements OnInit, OnDestroy {
    authService = inject(AuthService);
    private messageService = inject(MessageServiceWrapper);
    private router = inject(Router);


    readonly serverTasksDialog = viewChild.required<ServerTasksComponent>('serverTasksDialog');

    menuItems: MenuItem[] = [];
    private authSub!: Subscription;

    // Login
    email: string = '';
    password: string = '';
    loginDialogVisible: boolean = false;

    // Edit Profile
    editProfileDialogVisible: boolean = false;
    editFirstName: string = '';
    editLastName: string = '';
    editNewPassword: string = '';
    editConfirmPassword: string = '';

    ngOnInit() {
        this.buildMenu();
        this.authSub = this.authService.authChanged$.subscribe(() => this.buildMenu());
    }

    ngOnDestroy() {
        this.authSub?.unsubscribe();
    }

    private buildMenu() {
        if (this.authService.isLoggedIn) {
            this.menuItems = [
                { label: 'Edit Profile', icon: 'manage_accounts', command: () => this.openEditProfileDialog() },
                { label: 'Taakstatus', icon: 'dns', command: () => this.serverTasksDialog().open() },
                { label: 'Downloads', icon: 'download', command: () => this.router.navigate(['/downloads']) },
                { separator: true },
                { label: 'Logout', icon: 'power_settings_new', command: () => this.logout() }
            ];
        } else {
            this.menuItems = [
                { label: 'Login', icon: 'login', command: () => this.openLoginDialog() }
            ];
        }
    }

    // ── Login ──────────────────────────────────────────────────────────────────

    openLoginDialog() {
        this.email = '';
        this.password = '';
        this.loginDialogVisible = true;
    }

    login() {
        this.authService.userLogin({ email: this.email, password: this.password }).subscribe({
            next: () => {
                this.loginDialogVisible = false;
                this.messageService.showMessage('success', 'Login successful', `Welcome ${this.authService.firstName}`);
            },
            error: (err) => this.messageService.showMessage('error', 'Login failed', err.message)
        });
    }

    logout() {
        this.authService.logout();
    }

    // ── Edit Profile ───────────────────────────────────────────────────────────

    openEditProfileDialog() {
        this.editFirstName = this.authService.firstName;
        this.editLastName = this.authService.lastName;
        this.editNewPassword = '';
        this.editConfirmPassword = '';
        this.editProfileDialogVisible = true;
    }

    saveProfile() {
        if (!this.editFirstName || !this.editLastName) {
            this.messageService.showMessage('error', 'Validation', 'First and last name are required');
            return;
        }
        if (this.editNewPassword && this.editNewPassword !== this.editConfirmPassword) {
            this.messageService.showMessage('error', 'Validation', 'Passwords do not match');
            return;
        }
        const data: any = { firstName: this.editFirstName, lastName: this.editLastName };
        if (this.editNewPassword) data.password = this.editNewPassword;

        this.authService.updateProfile(data).subscribe({
            next: () => {
                this.editProfileDialogVisible = false;
                this.messageService.showMessage('success', 'Profile updated', 'Your profile has been saved');
            },
            error: (err) => this.messageService.showMessage('error', 'Error', err.message)
        });
    }

}
