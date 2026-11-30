import { Component, computed, DestroyRef, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, Observable, Subscription } from 'rxjs';
import { Review, Friendship, PublishedTrack, StudioTrack, Version } from '../../shared/models/workshop.model';
import { AuthService } from '../../shared/services/auth.service';
import { errorMessage, WorkshopService } from '../../shared/services/workshop.service';

import { AudioControlsComponent } from '../audio-controls/audio-controls';
import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';
import { WaveformComponent } from '../waveform/waveform';

type ReviewThread = { review: Review; replies: Review[] };

@Component({
  imports: [DatePipe, NgTemplateOutlet, ReactiveFormsModule, RouterLink, AudioControlsComponent, ProfileAvatarComponent, WaveformComponent],
  templateUrl: './studio-page.html',
  styleUrl: './studio-page.css',
})
export class StudioPageComponent implements OnDestroy {
  private readonly api = inject(WorkshopService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  readonly isPublic = this.route.snapshot.data['public'] === true;
  readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  readonly track = signal<StudioTrack | PublishedTrack | null>(null);
  readonly studio = computed(() => {
    const track = this.track();
    return track && 'versions' in track ? track : null;
  });
  readonly publication = computed(() => {
    const track = this.track();
    return track && 'version' in track ? track : null;
  });
  readonly versions = computed(() => {
    const track = this.track();
    return track ? 'versions' in track ? track.versions : [track.version] : [];
  });
  readonly version = signal<Version | null>(null);
  readonly friends = signal<Friendship[]>([]);
  readonly reviews = signal<Review[]>([]);
  readonly threads = computed<ReviewThread[]>(() => {
    const replies = new Map<string, Review[]>();
    for (const review of this.reviews()) {
      if (review.parentId) {
        const group = replies.get(review.parentId) ?? [];
        group.push(review);
        replies.set(review.parentId, group);
      }
    }
    for (const group of replies.values()) {
      group.sort((first, second) => first.createdAt.localeCompare(second.createdAt));
    }
    return this.reviews().filter(review => !review.parentId).map(review => ({
      review, replies: replies.get(review.id) ?? [],
    }));
  });
  readonly reviewFilter = signal<'all' | 'open' | 'resolved'>('all');
  readonly reviewSort = signal<'recent' | 'oldest' | 'timestamp'>('recent');
  readonly reviewCounts = computed(() => {
    const threads = this.threads();
    return {
      total: threads.length,
      open: threads.filter(thread => !thread.review.deleted && !thread.review.resolved).length,
      resolved: threads.filter(thread => thread.review.resolved && !thread.review.deleted).length,
    };
  });
  readonly visibleThreads = computed(() => {
    const filter = this.reviewFilter();
    const threads = this.threads().filter(thread => {
      if (filter === 'open') return !thread.review.deleted && !thread.review.resolved;
      if (filter === 'resolved') return thread.review.resolved && !thread.review.deleted;
      return true;
    });
    const sort = this.reviewSort();
    return threads.sort((first, second) => {
      if (sort === 'timestamp') {
        const firstSecond = first.review.second;
        const secondSecond = second.review.second;
        if (firstSecond === null && secondSecond === null) return this.compareRecent(first, second);
        if (firstSecond === null) return 1;
        if (secondSecond === null) return -1;
        if (firstSecond !== secondSecond) return firstSecond - secondSecond;
        return this.compareRecent(first, second);
      }
      return sort === 'oldest'
        ? first.review.createdAt.localeCompare(second.review.createdAt)
        : second.review.createdAt.localeCompare(first.review.createdAt);
    });
  });
  readonly waveMarkers = computed(() => this.threads().flatMap(thread => {
    const second = thread.review.second;
    if (second === null || thread.review.deleted) return [];
    return [{
      id: thread.review.id,
      second,
      resolved: thread.review.resolved,
      label: `Retour de ${thread.review.author?.pseudo || thread.review.author?.name || 'un ami'} à ${this.time(second)}`,
    }];
  }));
  readonly availableFriends = computed(() => this.friends().filter(link =>
    link.status === 'accepted' && !this.studio()?.shares.some(share => share.person.id === link.person.id),
  ));
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly audioSource = signal('');
  readonly audioBusy = signal(false);
  readonly audioError = signal('');
  readonly duration = signal(0);
  readonly seconds = signal(0);
  readonly busy = signal(false);
  readonly status = signal('');
  readonly actionError = signal('');
  readonly reviewError = signal('');
  readonly uploadProgress = signal<number | null>(null);
  readonly versionFile = signal<File | null>(null);
  readonly replyTo = signal<Review | null>(null);
  readonly editing = signal<Review | null>(null);
  readonly reviewText = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(1200)] });
  readonly editingText = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(1200)] });
  readonly atCurrentTime = new FormControl(false, { nonNullable: true });
  readonly versionNote = new FormControl('', { nonNullable: true });
  readonly sharePerson = new FormControl('', { nonNullable: true });
  readonly shareMessage = new FormControl('', { nonNullable: true });
  readonly metadata = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    artist: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    tags: new FormControl('', { nonNullable: true }),
  });

  private id = '';
  private trackRequest?: Subscription;
  private audioRequest?: Subscription;
  private reviewsRequest?: Subscription;
  private seekAfterLoad?: number;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.clearAudio();
      this.reviewsRequest?.unsubscribe();
      this.id = params.get('id') ?? '';
      this.track.set(null);
      this.version.set(null);
      this.status.set('');
      this.actionError.set('');
      this.load();
    });
  }

  ngOnDestroy(): void { this.clearAudio(); }

  load(preferredId?: string): void {
    this.trackRequest?.unsubscribe();
    this.loadError.set('');
    this.loading.set(true);
    const request: Observable<StudioTrack | PublishedTrack> = this.isPublic ? this.api.published(this.id) : this.api.studio(this.id);
    this.trackRequest = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: track => {
        this.track.set(track);
        this.loading.set(false);
        const all = this.versions();
        const selected = all.find(item => item.id === (preferredId ?? this.version()?.id)) ?? all.at(-1);
        if (selected && selected.id !== this.version()?.id) this.selectVersion(selected);
        if ('versions' in track && track.canManage) {
          this.metadata.setValue({
            title: track.title, artist: track.artist || '', description: track.description || '', tags: track.tags?.join(', ') || '',
          });
          this.api.friendships().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: friends => this.friends.set(friends),
            error: () => this.actionError.set('Impossible de charger tes amis pour le partage.'),
          });
        }
      },
      error: (error: unknown) => {
        this.clearAudio();
        this.track.set(null);
        this.loading.set(false);
        this.loadError.set(errorMessage(error, 'Impossible de charger cette maquette.'));
      },
    });
  }

  selectVersion(version: Version): void {
    this.clearAudio();
    this.version.set(version);
    this.reviews.set([]);
    this.reviewFilter.set('all');
    this.reviewSort.set('recent');
    this.reviewError.set('');
    this.reviewText.reset();
    this.atCurrentTime.reset();
    this.replyTo.set(null);
    this.editing.set(null);
    if (this.isPublic) {
      this.audioSource.set(this.api.audioPath(this.id, version.id, true));
      return;
    }
    this.loadAudio();
    this.refreshReviews();
    if (!this.studio()?.canManage && this.versions().at(-1)?.id === version.id) {
      this.api.seen(this.id, version.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        error: (error: unknown) => this.reviewError.set(errorMessage(error, 'Impossible de marquer cette version comme vue.')),
      });
    }
  }

  loadAudio(): void {
    const version = this.version();
    if (!version || this.audioBusy()) return;
    this.audioBusy.set(true);
    this.audioError.set('');
    this.audioRequest = this.api.audio(this.id, version.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.audioSource.set(URL.createObjectURL(blob)); this.audioBusy.set(false); },
      error: (error: unknown) => {
        this.audioError.set(errorMessage(error, 'Impossible de charger l’audio. Vérifie que tu as encore accès à la maquette.'));
        this.audioBusy.set(false);
      },
    });
  }

  download(): void {
    const version = this.version();
    if (!version) return;
    this.run(this.api.audio(this.id, version.id, true), '', blob => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = version.originalName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  syncPlayer(): void {
    const player = this.player()?.nativeElement;
    if (!player) return;
    this.duration.set(Number.isFinite(player.duration) ? player.duration : 0);
    this.seconds.set(player.currentTime);
    if (this.seekAfterLoad !== undefined && this.duration() > 0) {
      const target = this.seekAfterLoad;
      this.seekAfterLoad = undefined;
      this.seek(target);
    }
  }

  seek(second: number): void {
    const player = this.player()?.nativeElement;
    if (player && this.duration() > 0) {
      player.currentTime = Math.min(second, this.duration());
      this.seconds.set(player.currentTime);
    } else {
      this.seekAfterLoad = second;
      if (!this.isPublic && !this.audioSource()) this.loadAudio();
    }
  }

  audioFailed(): void {
    if (this.audioSource()) this.audioError.set('Le lecteur ne peut pas ouvrir ce fichier audio.');
  }

  downloadPath(): string {
    const version = this.version();
    return version ? this.api.audioPath(this.id, version.id, true) + '?download=1' : '';
  }

  saveMetadata(): void {
    if (this.metadata.invalid) return;
    this.run(this.api.metadata(this.id, this.metadata.getRawValue()), 'Informations enregistrées.', () => this.load());
  }

  publish(versionId: string | null): void {
    this.run(this.api.publish(this.id, versionId), versionId ? 'Version publiée dans Découvrir.' : 'Publication retirée.', () => this.load());
  }

  chooseVersion(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.actionError.set('');
    if (file && (file.size === 0 || file.size > 25 * 1024 * 1024 || !/\.(mp3|wav|ogg|m4a|mp4)$/i.test(file.name))) {
      this.actionError.set('Choisis un fichier MP3, WAV, OGG ou M4A de 25 Mo maximum.');
      this.versionFile.set(null);
      input.value = '';
      return;
    }
    this.versionFile.set(file);
  }

  uploadVersion(input: HTMLInputElement): void {
    const file = this.versionFile();
    if (!file || this.busy()) return;
    this.busy.set(true);
    this.status.set('');
    this.actionError.set('');
    this.uploadProgress.set(0);
    this.api.addVersion(this.id, file, this.versionNote.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.uploadProgress.set(Math.round(100 * event.loaded / event.total));
        }
        if (event.type === HttpEventType.Response && event.body) {
          this.busy.set(false);
          this.uploadProgress.set(null);
          this.versionFile.set(null);
          this.versionNote.reset();
          input.value = '';
          this.status.set('Nouvelle version importée.');
          this.load(event.body.id);
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.uploadProgress.set(null);
        this.actionError.set(errorMessage(error, 'Impossible d’importer cette version.'));
      },
    });
  }

  share(): void {
    if (!this.sharePerson.value) return;
    this.run(this.api.share(this.id, this.sharePerson.value, this.shareMessage.value), 'Maquette partagée.', () => {
      this.sharePerson.reset();
      this.shareMessage.reset();
      this.load();
    });
  }

  revoke(personId: string): void {
    this.run(this.api.revoke(this.id, personId), 'Accès privé retiré.', () => this.load());
  }

  respond(review: Review): void {
    this.replyTo.set(review);
    this.atCurrentTime.reset();
  }

  refreshReviews(): void {
    const version = this.version();
    if (!version) return;
    this.reviewsRequest?.unsubscribe();
    this.reviewError.set('');
    this.reviewsRequest = this.api.reviews(this.id, version.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reviews => this.reviews.set(reviews),
      error: (error: unknown) => this.reviewError.set(errorMessage(error, 'Impossible de charger les retours.')),
    });
  }

  resolveAll(): void {
    const version = this.version();
    if (!version) return;
    const ids = this.threads()
      .filter(thread => !thread.review.deleted && !thread.review.resolved)
      .map(thread => thread.review.id);
    if (!ids.length) return;
    this.run(
      forkJoin(ids.map(id => this.api.updateReview(this.id, version.id, id, { resolved: true }))),
      'Retours marqués comme traités.',
      () => this.refreshReviews(),
    );
  }

  setReviewSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'recent' || value === 'oldest' || value === 'timestamp') {
      this.reviewSort.set(value);
    }
  }

  submitReview(): void {
    const version = this.version();
    if (!version || this.reviewText.invalid || !this.reviewText.value.trim()) return;
    const parent = this.replyTo();
    const currentTime = this.player()?.nativeElement.currentTime ?? this.seconds();
    const second = !parent && this.atCurrentTime.value && this.duration() > 0 ? currentTime : null;
    this.run(this.api.review(this.id, version.id, {
      text: this.reviewText.value, second, parentId: parent?.id,
    }), 'Retour envoyé.', () => {
      this.reviewText.reset();
      this.replyTo.set(null);
      this.atCurrentTime.reset();
      this.refreshReviews();
    });
  }

  edit(review: Review): void {
    this.editingText.setValue(review.text);
    this.editing.set(review);
  }

  saveEdit(): void {
    const review = this.editing();
    const version = this.version();
    if (!review || !version || this.editingText.invalid || !this.editingText.value.trim()) return;
    this.run(this.api.updateReview(this.id, version.id, review.id, { text: this.editingText.value }), 'Retour modifié.', () => {
      this.editing.set(null);
      this.refreshReviews();
    });
  }

  resolve(review: Review): void {
    const version = this.version();
    if (version) this.run(this.api.updateReview(this.id, version.id, review.id, { resolved: !review.resolved }), '', () => this.refreshReviews());
  }

  deleteReview(review: Review): void {
    const version = this.version();
    if (version && confirm('Supprimer ce message ?')) {
      this.run(this.api.removeReview(this.id, version.id, review.id), 'Message supprimé.', () => {
        if (this.editing()?.id === review.id) this.editing.set(null);
        if (this.replyTo()?.id === review.id) this.replyTo.set(null);
        this.refreshReviews();
      });
    }
  }

  time(value: number): string {
    const seconds = Math.floor(value);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  private compareRecent(first: ReviewThread, second: ReviewThread): number {
    return second.review.createdAt.localeCompare(first.review.createdAt);
  }

  private clearAudio(): void {
    this.audioRequest?.unsubscribe();
    this.seekAfterLoad = undefined;
    const source = this.audioSource();
    if (source.startsWith('blob:')) URL.revokeObjectURL(source);
    this.audioSource.set('');
    this.audioBusy.set(false);
    this.audioError.set('');
    this.duration.set(0);
    this.seconds.set(0);
  }

  private run<T>(request: Observable<T>, status: string, next: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.status.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => { this.busy.set(false); this.status.set(status); next(value); },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(errorMessage(error, 'Impossible d’effectuer cette action.'));
      },
    });
  }
}
