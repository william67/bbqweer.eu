import { UiModule } from 'src/app/ui/ui.module';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { AppLayoutComponent } from './app.layout.component';
import { AppTopbarComponent } from './app.topbar.component';
import { AppFooterComponent } from './app.footer.component';
import { AppLoginComponent } from '../components/login/app.login.component';
import { ServerTasksComponent } from '../components/server-tasks/server-tasks.component';
import { SimpleTableComponent } from 'src/app/ui/simple-table.component';

@NgModule({
    declarations: [
        AppLayoutComponent,
        AppTopbarComponent,
        AppFooterComponent,
        AppLoginComponent,
        ServerTasksComponent
    ],
    imports: [
        CommonModule,
        BrowserModule,
        BrowserAnimationsModule,
        FormsModule,
        HttpClientModule,
        RouterModule,
        UiModule,
        SimpleTableComponent,
    ],
    exports: [
        AppLayoutComponent
    ]
})
export class AppLayoutModule {}
