import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Page } from '../../shared/models/page.model';
import { PublishedTrack } from '../../shared/models/workshop.model';
import { errorMessage, WorkshopService } from '../../shared/services/workshop.service';
import { TrackListComponent } from '../track-list/track-list';

@Component({
  imports: [ReactiveFormsModule, TrackListComponent],
  templateUrl: './discovery-page.html',
  styleUrl: './discovery-page.css',
})
export class DiscoveryPageComponent {
  private readonly api = inject(WorkshopService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private filters = { query: '', tag: '' };
  readonly query = new FormControl('', { nonNullable: true });
  readonly tag = new FormControl('', { nonNullable: true });
  readonly results = signal<Page<PublishedTrack> | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  constructor() { this.load(1); }

  search(): void {
    this.filters = { query: this.query.value, tag: this.tag.value };
    this.load(1);
  }

  load(page: number): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = this.api.discover(this.filters.query, this.filters.tag, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.results.set(result); this.loading.set(false); },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'Le catalogue est momentanément indisponible.'));
        this.loading.set(false);
      },
    });
  }
}
