import { Component, OnDestroy, ChangeDetectionStrategy, inject } from '@angular/core';
import { ServerTasksService } from 'src/app/services/server-tasks.service';
import { NtfyService } from 'src/app/services/ntfy.service';
import { MessageServiceWrapper } from 'src/app/services/message.service';
import { ServerTaskRunsService, TaskRunRange, TaskRunsResponse } from 'src/app/services/server-task-runs.service';
import { formatBytes, formatDuration } from 'src/app/utils/format.util';
import { DialogComponent } from '../../ui/dialog.component';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { SimpleTableComponent } from '../../ui/simple-table.component';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { MatButtonToggleGroup, MatButtonToggle } from '@angular/material/button-toggle';
import { FormsModule } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { DatePipe } from '@angular/common';

@Component({
    selector: 'app-server-tasks',
    templateUrl: './server-tasks.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [DialogComponent, MatButton, MatIcon, SimpleTableComponent, MatProgressBar, MatTooltip, MatButtonToggleGroup, FormsModule, MatButtonToggle, MatCheckbox, DatePipe]
})
export class ServerTasksComponent implements OnDestroy {
    private svc = inject(ServerTasksService);
    private ntfyService = inject(NtfyService);
    private messageServiceWrapper = inject(MessageServiceWrapper);
    private runsService = inject(ServerTaskRunsService);


    visible = false;
    tasks: any[] = [];
    private pollTimer: any;

    // Run history of one task
    private tasksWithRuns = new Set<string>();
    runsVisible = false;
    runsTask = '';
    runsRange: TaskRunRange = '24h';
    runsOnlyDownloads = false;
    runsData: TaskRunsResponse | null = null;
    runsError = '';
    runsLoading = false;
    rangeOptions = [{ label: '24 uur', value: '24h' }, { label: '7 dagen', value: '7d' }, { label: '30 dagen', value: '30d' }];

    readonly formatBytes = formatBytes;
    readonly formatDuration = formatDuration;

    open() {
        this.visible = true;
        this.load();
        this.runsService.getTasksWithRuns().subscribe({
            next: codes => this.tasksWithRuns = new Set(codes),
            error: () => {}
        });
        this.pollTimer = setInterval(() => this.load(), 2000);
    }

    close() {
        this.visible = false;
        clearInterval(this.pollTimer);
    }

    private load() {
        this.svc.getTasks().subscribe({
            next: data => this.tasks = data,
            error: () => {}
        });
    }

    hasHistory(taskCode: string): boolean {
        return this.tasksWithRuns.has(taskCode);
    }

    openRuns(taskCode: string) {
        this.runsTask = taskCode;
        this.runsData = null;
        this.runsVisible = true;
        this.loadRuns();
    }

    loadRuns() {
        this.runsLoading = true;
        this.runsError = '';
        const task = this.runsTask;
        this.runsService.getRuns(task, this.runsRange, this.runsOnlyDownloads).subscribe({
            next: data => {
                if (task !== this.runsTask) return;
                this.runsData = data;
                this.runsLoading = false;
            },
            error: err => {
                this.runsLoading = false;
                this.runsError = err.error?.error || err.message || 'Er is een fout opgetreden';
            }
        });
    }

    progressValue(t: any): number {
        if (!t.progressTotal) return 0;
        return Math.round((t.currentProgress / t.progressTotal) * 100);
    }

    statusSeverity(t: any): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
        if (t.isRunning && t.lastStatus !== 'active') return 'info';
        switch (t.lastStatus) {
            case 'active':  return 'success';
            case 'success': return 'success';
            case 'partial': return 'warn';
            case 'error':   return 'danger';
            default:        return 'secondary';
        }
    }

    statusLabel(t: any): string {
        return (t.isRunning && t.lastStatus !== 'active') ? 'running' : (t.lastStatus ?? '—');
    }

    sendTestMessage() {
        this.ntfyService.sendTest('server').subscribe({
            next: () => this.messageServiceWrapper.showMessage('success', 'Verstuurd', 'Testbericht ingepland'),
            error: (err) => this.messageServiceWrapper.showMessage('error', 'Mislukt', err.message ?? err)
        });
    }

    ngOnDestroy() {
        clearInterval(this.pollTimer);
    }
}
