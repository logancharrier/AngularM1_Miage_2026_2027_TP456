import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Observable, Subscription } from 'rxjs';
import { Friendship, Person, PublishedTrack } from '../../shared/models/workshop.model';
import { NotificationsService } from '../../shared/services/notifications.service';
import { errorMessage, WorkshopService } from '../../shared/services/workshop.service';
import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';
import { TrackListComponent } from '../track-list/track-list';

@Component({
  imports: [ReactiveFormsModule, RouterLink, TrackListComponent, ProfileAvatarComponent],
  templateUrl: './social-page.html',
  styleUrl: './social-page.css',
})
export class SocialPageComponent {
  private readonly api = inject(WorkshopService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationsService);
  private readonly lastFriendNotice = computed(() => this.notifications.items()
    .find(notice => notice.kind === 'invite' || notice.kind === 'accepted')?.id);
  private searchRequest?: Subscription;
  private friendsRequest?: Subscription;
  readonly query = new FormControl('', { nonNullable: true });
  readonly results = signal<Person[] | null>(null);
  readonly relations = signal<Friendship[]>([]);
  readonly activity = signal<PublishedTrack[]>([]);
  readonly incoming = computed(() => this.relations().filter(link => link.status === 'pending' && !link.outgoing));
  readonly outgoing = computed(() => this.relations().filter(link => link.status === 'pending' && link.outgoing));
  readonly friends = computed(() => this.relations().filter(link => link.status === 'accepted'));
  readonly loading = signal(true);
  readonly searching = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly searchError = signal('');
  readonly status = signal('');

  constructor() {
    effect(() => {
      this.lastFriendNotice();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.friendsRequest?.unsubscribe();
    this.friendsRequest = forkJoin({ relations: this.api.friendships(), activity: this.api.activity() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.relations.set(result.relations);
          this.activity.set(result.activity);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(errorMessage(error, 'Impossible de charger tes amis.'));
          this.loading.set(false);
        },
      });
  }

  find(): void {
    this.searchRequest?.unsubscribe();
    this.searchError.set('');
    this.results.set(null);
    if (!this.query.value.trim()) { this.searching.set(false); return; }
    this.searching.set(true);
    this.searchRequest = this.api.people(this.query.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: results => { this.results.set(results); this.searching.set(false); },
      error: (error: unknown) => {
        this.searchError.set(errorMessage(error, 'La recherche a échoué.'));
        this.searching.set(false);
      },
    });
  }

  invite(user: Person): void {
    this.run(this.api.invite(user.id), 'Invitation envoyée.');
  }

  accept(link: Friendship): void {
    this.run(this.api.accept(link.id), 'Invitation acceptée.');
  }

  remove(link: Friendship): void {
    if (link.status === 'accepted' && !confirm('Retirer cet ami et fermer vos partages privés mutuels ?')) return;
    this.run(this.api.removeFriendship(link.id), link.status === 'accepted' ? 'Ami retiré.' : 'Invitation supprimée.');
  }

  relationship(personId: string): Friendship | undefined {
    return this.relations().find(link => link.person.id === personId);
  }

  private run(action: Observable<unknown>, status: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.status.set('');
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.status.set(status); this.load(); },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(errorMessage(error, 'Impossible de mettre à jour cette relation.'));
      },
    });
  }
}
