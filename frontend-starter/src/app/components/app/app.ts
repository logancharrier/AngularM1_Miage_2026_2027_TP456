import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, NotificationBellComponent, ProfileAvatarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly displayName = computed(() => {
    const user = this.auth.currentUser();
    return user?.pseudo || user?.name || 'Compte';
  });

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
