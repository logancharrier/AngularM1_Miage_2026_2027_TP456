import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { AuthResponse } from '../models/auth-response.model';
import { User } from '../models/user.model';

/** Handles authentication and the current user's profile. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  readonly currentUser = signal<User | null>(this.getStoredUser());
  readonly token = signal<string | null>(localStorage.getItem('gpc_token'));

  login(email: string, password: string) {
    return this.http
      .post<AuthResponse>('/api/auth/login', { email, password })
      .pipe(tap((response) => this.storeAuthentication(response)));
  }

  register(name: string, email: string, password: string) {
    return this.http
      .post<AuthResponse>('/api/auth/register', { name, email, password })
      .pipe(tap((response) => this.storeAuthentication(response)));
  }

  profile() {
    return this.http
      .get<User>('/api/users/me')
      .pipe(
        tap(user => this.storeUser(user))
      );
  }

  update(name: string, profile?: { pseudo: string; bio: string }) {
    return this.http
      .put<User>('/api/users/me', { name, ...profile })
      .pipe(
        tap(user => this.storeUser(user))
      );
  }

  profilePhoto() {
    return this.http.get('/api/users/me/photo', { responseType: 'blob' });
  }

  uploadProfilePhoto(photo: File) {
    const body = new FormData();
    body.append('photo', photo);
    return this.http.put<User>('/api/users/me/photo', body).pipe(tap(user => this.storeUser(user)));
  }

  deleteProfilePhoto() {
    return this.http.delete<User>('/api/users/me/photo').pipe(tap(user => this.storeUser(user)));
  }

  logout(): void {
    localStorage.removeItem('gpc_token');
    localStorage.removeItem('gpc_user');
    this.token.set(null);
    this.currentUser.set(null);
  }

  private storeAuthentication(response: AuthResponse): void {
    localStorage.setItem('gpc_token', response.token);
    this.token.set(response.token);
    this.storeUser(response.user);
  }

  private storeUser(user: User): void {
    this.currentUser.set(user);
    localStorage.setItem('gpc_user', JSON.stringify(user));
  }

  private getStoredUser(): User | null {
    try {
      const stored = localStorage.getItem('gpc_user');
      return stored ? (JSON.parse(stored) as User) : null;
    } catch {
      return null;
    }
  }
}
