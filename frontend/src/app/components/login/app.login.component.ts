import { Component, computed, inject, signal, viewChild } from '@angular/core';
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
    imports: [MatMenu, MatDivider, MatMenuItem, MatIcon, MatMenuTrigger, DialogComponent, MatFormField, MatInput, FormsModule, MatButton, ServerTasksComponent]
})
export class AppLoginComponent {
    authService = inject(AuthService);
    private messageService = inject(MessageServiceWrapper);
    private router = inject(Router);


    readonly serverTasksDialog = viewChild.required<ServerTasksComponent>('serverTasksDialog');

    readonly menuItems = computed<MenuItem[]>(() => this.authService.isLoggedIn()
        ? [
            { label: 'Edit Profile', icon: 'manage_accounts', command: () => this.openEditProfileDialog() },
            { label: 'Taakstatus', icon: 'dns', command: () => this.serverTasksDialog().open() },
            { label: 'Downloads', icon: 'download', command: () => this.router.navigate(['/downloads']) },
            { separator: true },
            { label: 'Logout', icon: 'power_settings_new', command: () => this.logout() }
        ]
        : [
            { label: 'Login', icon: 'login', command: () => this.openLoginDialog() }
        ]);

    // Login
    readonly email = signal('');
    readonly password = signal('');
    readonly loginDialogVisible = signal(false);

    // Edit Profile
    readonly editProfileDialogVisible = signal(false);
    readonly editFirstName = signal('');
    readonly editLastName = signal('');
    readonly editNewPassword = signal('');
    readonly editConfirmPassword = signal('');

    // ── Login ──────────────────────────────────────────────────────────────────

    openLoginDialog() {
        this.email.set('');
        this.password.set('');
        this.loginDialogVisible.set(true);
    }

    login() {
        this.authService.userLogin({ email: this.email(), password: this.password() }).subscribe({
            next: () => {
                this.loginDialogVisible.set(false);
                this.messageService.showMessage('success', 'Login successful', `Welcome ${this.authService.firstName()}`);
            },
            error: (err) => this.messageService.showMessage('error', 'Login failed', err.message)
        });
    }

    logout() {
        this.authService.logout();
    }

    // ── Edit Profile ───────────────────────────────────────────────────────────

    openEditProfileDialog() {
        this.editFirstName.set(this.authService.firstName());
        this.editLastName.set(this.authService.lastName());
        this.editNewPassword.set('');
        this.editConfirmPassword.set('');
        this.editProfileDialogVisible.set(true);
    }

    saveProfile() {
        const firstName = this.editFirstName(), lastName = this.editLastName(), password = this.editNewPassword();
        if (!firstName || !lastName) {
            this.messageService.showMessage('error', 'Validation', 'First and last name are required');
            return;
        }
        if (password && password !== this.editConfirmPassword()) {
            this.messageService.showMessage('error', 'Validation', 'Passwords do not match');
            return;
        }
        const data: any = { firstName, lastName };
        if (password) data.password = password;

        this.authService.updateProfile(data).subscribe({
            next: () => {
                this.editProfileDialogVisible.set(false);
                this.messageService.showMessage('success', 'Profile updated', 'Your profile has been saved');
            },
            error: (err) => this.messageService.showMessage('error', 'Error', err.message)
        });
    }
}
