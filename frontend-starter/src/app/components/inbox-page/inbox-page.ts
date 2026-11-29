import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SharedTrack } from '../../shared/models/workshop.model';
import { noticeLabel, NotificationsService } from '../../shared/services/notifications.service';
import { errorMessage, WorkshopService } from '../../shared/services/workshop.service';
import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';

@Component({
  imports: [DatePipe, RouterLink, ProfileAvatarComponent],
  templateUrl: './inbox-page.html',
  styleUrl: './inbox-page.css',
})
export class InboxPageComponent {
  private readonly api = inject(WorkshopService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sharesLoading = signal(true);
  private readonly sharesError = signal('');
  readonly isNotifications = inject(ActivatedRoute).snapshot.data['notifications'] === true;
  readonly notices = inject(NotificationsService);
  readonly shares = signal<SharedTrack[]>([]);
  readonly loading = computed(() => this.isNotifications ? this.notices.loading() : this.sharesLoading());
  readonly error = computed(() => this.isNotifications ? this.notices.error() : this.sharesError());
  readonly label = noticeLabel;

  constructor() {
    if (this.isNotifications) return;
    this.api.shared().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: shares => { this.shares.set(shares); this.sharesLoading.set(false); },
      error: (error: unknown) => {
        this.sharesError.set(errorMessage(error, 'Impossible de charger les maquettes partagées.'));
        this.sharesLoading.set(false);
      },
    });
  }
}
