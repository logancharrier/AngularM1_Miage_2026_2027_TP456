import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Page } from '../models/page.model';
import { Track } from '../models/track.model';

/** Encapsulates all HTTP operations for backing tracks. */
@Injectable({ providedIn: 'root' })
export class TrackService {
  private readonly http = inject(HttpClient);

  list(page = 1, limit = 5, filters?: { q: string; visibility: string }) {
    return this.http.get<Page<Track>>('/api/tracks', {
      params: { page, limit, ...filters },
    });
  }

  upload(file: File, title: string, metadata?: { artist: string; description: string; tags: string }) {
    const body = new FormData();
    body.append('audio', file);
    body.append('title', title);
    for (const [key, value] of Object.entries(metadata ?? {})) body.append(key, value);
    return this.http.post<Track>('/api/tracks', body, {
      reportProgress: true,
      observe: 'events',
    });
  }

  audio(id: string) {
    return this.http.get(`/api/tracks/${id}/audio`, {
      responseType: 'blob',
    });
  }

  delete(id: string) {
    return this.http.delete<void>(`/api/tracks/${id}`);
  }
}
