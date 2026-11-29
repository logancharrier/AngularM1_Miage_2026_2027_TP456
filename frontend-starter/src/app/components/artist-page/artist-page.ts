import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ArtistProfile } from '../../shared/models/workshop.model';
import { errorMessage, WorkshopService } from '../../shared/services/workshop.service';
import { TrackListComponent } from '../track-list/track-list';

import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';

@Component({
  imports: [RouterLink, TrackListComponent, ProfileAvatarComponent],
  templateUrl: './artist-page.html',
  styleUrl: './artist-page.css',
})
export class ArtistPageComponent {
  private readonly api = inject(WorkshopService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private id = '';
  readonly profile = signal<ArtistProfile | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = params.get('id') ?? '';
      this.profile.set(null);
      this.load(1);
    });
  }

  load(page: number): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = this.api.artist(this.id, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => { this.profile.set(profile); this.loading.set(false); },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'Impossible de charger ce profil.'));
        this.loading.set(false);
      },
    });
  }
}
