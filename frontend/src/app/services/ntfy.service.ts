import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from 'src/app/services/auth.service';

@Injectable({ providedIn: 'root' })
export class NtfyService {
    private http = inject(HttpClient);
    private authService = inject(AuthService);


    private baseUrl = `${environment.apiUrl}/ntfy`;
    private get headers() { return { 'x-access-token': this.authService.jwtToken }; }

    sendTest(type: 'traffic' | 'lightning' | 'server'): Observable<{ queued: boolean }> {
        return this.http.post<{ queued: boolean }>(`${this.baseUrl}/test`, { type }, { headers: this.headers });
    }
}
