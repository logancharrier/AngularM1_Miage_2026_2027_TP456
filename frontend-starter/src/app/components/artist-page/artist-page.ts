import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ArtistProfile, Friendship } from '../../shared/models/workshop.model';
import { AuthService } from '../../shared/services/auth.service';
import { NotificationsService } from '../../shared/services/notifications.service';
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
  protected readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationsService);
  private request?: Subscription;
  private inviteRequest?: Subscription;
  private id = '';
  readonly profile = signal<ArtistProfile | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  private readonly artistId = computed(() => this.profile()?.artist.id);
  private readonly friendNotice = computed(() => this.notifications.items()
    .find(notice => notice.kind === 'invite' || notice.kind === 'accepted')?.id);
  protected readonly relation = signal<Friendship | undefined>(undefined);
  protected readonly checkingRelation = signal(true);
  protected readonly relationError = signal('');
  protected readonly invitationError = signal('');
  protected readonly sending = signal(false);
  private readonly relationRevision = signal(0);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.inviteRequest?.unsubscribe();
      this.sending.set(false);
      this.invitationError.set('');
      this.relation.set(undefined);
      this.checkingRelation.set(true);
      this.relationError.set('');
      this.id = params.get('id') ?? '';
      this.profile.set(null);
      this.load(1);
    });

    effect(onCleanup => {
      const id = this.artistId();
      const viewer = this.auth.currentUser()?.id;
      this.friendNotice();
      this.relationRevision();
      if (!id || !this.auth.token() || id === viewer) return;

      const request = untracked(() => this.loadRelation(id));
      onCleanup(() => request.unsubscribe());
    });
  }

  protected requestFriendship(): void {
    const artist = this.profile()?.artist;
    if (!artist || this.sending() || this.checkingRelation() || this.relation() ||
        !this.auth.token() || artist.id === this.auth.currentUser()?.id) return;

    this.sending.set(true);
    this.invitationError.set('');
    this.inviteRequest = this.api.invite(artist.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ id }) => {
        this.relation.set({ id, status: 'pending', outgoing: true, person: artist });
        this.sending.set(false);
        this.refreshRelation();
      },
      error: (error: unknown) => {
        this.sending.set(false);
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.refreshRelation();
          return;
        }
        this.invitationError.set(errorMessage(error, 'Impossible d’envoyer la demande d’ami.'));
      },
    });
  }

  protected refreshRelation(): void {
    this.relationRevision.update(count => count + 1);
  }

  private loadRelation(artistId: string): Subscription {
    this.checkingRelation.set(true);
    this.relationError.set('');
    return this.api.friendships().subscribe({
      next: relations => {
        this.relation.set(relations.find(link => link.person.id === artistId));
        this.checkingRelation.set(false);
      },
      error: (error: unknown) => {
        this.relationError.set(errorMessage(error, 'Impossible de vérifier le statut de la demande d’ami.'));
        this.checkingRelation.set(false);
      },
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
