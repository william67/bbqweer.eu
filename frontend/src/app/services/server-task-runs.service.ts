import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from './auth.service';

export type TaskRunRange = '24h' | '7d' | '30d';

export interface TaskRunPart {
    part: string;
    startedAt: string;
    finishedAt: string;
    durationSec: number;
    bytesDownloaded: number;
}

export interface TaskRun {
    id: number;
    startedAt: string;
    finishedAt: string | null;
    durationSec: number | null;
    status: string | null;
    message: string | null;
    errorCount: number;
    lastErrorMessage: string | null;
    items: number | null;
    bytesDownloaded: number;
    parts: TaskRunPart[];
}

export interface TaskRunsResponse {
    code: string;
    range: TaskRunRange;
    totals: {
        runs: number; failed: number; partial: number; bytes: number; withDownload: number;
        avgDurationSec: number | null; maxDurationSec: number | null;
    };
    onlyDownloads: boolean;
    truncated: boolean;
    runs: TaskRun[];
}

export interface DownloadBucket {
    hour: string;       // UTC, start of the hour
    key: string;        // task code, or "<task code>:<part>"
    bytes: number;
}

@Injectable({ providedIn: 'root' })
export class ServerTaskRunsService {
    private http = inject(HttpClient);
    private auth = inject(AuthService);

    private url = `${environment.apiUrl}/server-tasks/runs`;

    private get headers() {
        return new HttpHeaders({ 'x-access-token': this.auth.jwtToken ?? '' });
    }

    getRuns(code: string, range: TaskRunRange, onlyDownloads = false): Observable<TaskRunsResponse> {
        let params = new HttpParams().set('code', code).set('range', range);
        if (onlyDownloads) params = params.set('onlyDownloads', '1');
        return this.http.get<TaskRunsResponse>(this.url, { headers: this.headers, params });
    }

    getTasksWithRuns(): Observable<string[]> {
        return this.http.get<string[]>(`${this.url}/tasks`, { headers: this.headers });
    }

    getDownloads(): Observable<DownloadBucket[]> {
        return this.http.get<DownloadBucket[]>(`${this.url}/downloads`, { headers: this.headers });
    }
}
