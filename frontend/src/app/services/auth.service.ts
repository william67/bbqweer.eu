import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subject, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { LocalStorageService } from './local-storage.service';
import { environment } from 'src/environments/environment';
import { jwtDecode } from 'jwt-decode';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private localStorageService = inject(LocalStorageService);

  private apiUrl = environment.apiUrl;

  userId!: number;
  email!: string;
  userRoles: string[] = [];
  jwtToken: string = '';
  decodedJwtToken: any;
  iat?: Date;
  exp?: Date;

  private _authChanged$ = new Subject<void>();
  authChanged$ = this._authChanged$.asObservable();

  private readonly _isLoggedIn = signal(false);
  private readonly _firstName = signal('Not logged in');
  private readonly _lastName = signal('');
  readonly isLoggedIn = this._isLoggedIn.asReadonly();
  readonly firstName = this._firstName.asReadonly();
  readonly lastName = this._lastName.asReadonly();

  private setLoggedIn(value: boolean) {
    this._isLoggedIn.set(value);
    this._authChanged$.next();
  }

  constructor() {
    const stored = this.localStorageService.getData('jwtToken');
    if (stored) { this.jwtToken = stored; }
  }

  hasRole(role: string): boolean {
    return this.userRoles.includes(role);
  }

  logout() {
    this.userId = 0;
    this._firstName.set('Not logged in');
    this._lastName.set('');
    this.userRoles = [];
    this.jwtToken = '';
    this.localStorageService.removeData('jwtToken');
    this.decodedJwtToken = undefined;
    this.iat = undefined;
    this.exp = undefined;
    this.setLoggedIn(false);
  }

  userLogin(body: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/auth/login`, body).pipe(
      tap((response: any) => {
        this.userId = response.userId;
        this._firstName.set(response.firstName);
        this._lastName.set(response.lastName ?? '');
        this.userRoles = response.userRoles ?? ['admin'];
        this.jwtToken = response.token;
        this.localStorageService.saveData('jwtToken', response.token);
        this.decodedJwtToken = jwtDecode(response.token);
        this.iat = new Date(this.decodedJwtToken.iat * 1000);
        this.exp = new Date(this.decodedJwtToken.exp * 1000);
        this.setLoggedIn(true);
      }),
      catchError((error: HttpErrorResponse) => {
        this.logout();
        return this.handleError(error);
      })
    );
  }

  checkToken(body: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/auth/checktoken`, body).pipe(
      tap((response: any) => {
        this.userId = response.userId;
        this._firstName.set(response.firstName);
        this._lastName.set(response.lastName ?? '');
        this.userRoles = response.userRoles ?? ['admin'];
        this.jwtToken = body.token;
        this.decodedJwtToken = jwtDecode(body.token);
        this.iat = new Date(this.decodedJwtToken.iat * 1000);
        this.exp = new Date(this.decodedJwtToken.exp * 1000);
        this.setLoggedIn(true);
      }),
      catchError((error: HttpErrorResponse) => {
        this.logout();
        return this.handleError(error);
      })
    );
  }

  updateProfile(data: { firstName: string; lastName: string; password?: string }): Observable<any> {
    const body: any = { firstName: data.firstName, lastName: data.lastName };
    if (data.password) body.password = data.password;
    return this.http.put<any>(`${this.apiUrl}/users/${this.userId}`, body, {
      headers: { 'x-access-token': this.jwtToken }
    }).pipe(
      tap(() => {
        this._firstName.set(data.firstName);
        this._lastName.set(data.lastName);
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error))
    );
  }

  handleError(error: HttpErrorResponse) {
    let errorMessage: string;
    if (error.error instanceof ErrorEvent) {
      errorMessage = 'An error occurred: ' + error.error.message;
    } else {
      errorMessage = `Backend returned code ${error.status}, body was: ${JSON.stringify(error.error, null, 2)}`;
    }
    console.error(errorMessage);
    return throwError(() => new Error(errorMessage));
  }
}
