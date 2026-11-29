import { Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PublishedTrack } from '../../shared/models/workshop.model';

@Component({
  selector: 'app-track-list',
  imports: [DatePipe, RouterLink],
  templateUrl: './track-list.html',
  styleUrl: './track-list.css',
})
export class TrackListComponent {
  readonly tracks = input.required<PublishedTrack[]>();
  readonly showPublisher = input(true);
  readonly empty = input('Aucune maquette trouvée.');
  readonly start = input(0);

  position(index: number): string {
    return String(this.start() + index + 1).padStart(2, '0');
  }
}
