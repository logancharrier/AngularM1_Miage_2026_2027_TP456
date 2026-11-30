import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Page } from '../models/page.model';
import { ArtistProfile, Friendship, Notice, Person, PublishedTrack, Review, SharedTrack, StudioTrack, Version } from '../models/workshop.model';

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
    return error.error.message;
  }
  if (error instanceof HttpErrorResponse && error.status === 404) {
    return 'Ce contenu est introuvable ou son accès a été retiré.';
  }
  return fallback;
}

@Injectable({ providedIn: 'root' })
export class WorkshopService {
  private readonly http = inject(HttpClient);

  discover(q: string, tag: string, page: number) {
    return this.http.get<Page<PublishedTrack>>('/api/catalogue', { params: { q, tag, page, limit: 9 } });
  }

  published(id: string) {
    return this.http.get<PublishedTrack>(`/api/catalogue/${id}`);
  }

  artist(id: string, page: number) {
    return this.http.get<ArtistProfile>(`/api/artists/${id}`, { params: { page, limit: 9 } });
  }

  studio(id: string) {
    return this.http.get<StudioTrack>(`/api/tracks/${id}`);
  }

  audioPath(id: string, versionId: string, publicTrack = false) {
    const base = publicTrack ? 'catalogue' : 'tracks';
    return `/api/${base}/${id}/versions/${versionId}/audio`;
  }

  audio(id: string, versionId: string, download = false) {
    return this.http.get(this.audioPath(id, versionId), {
      params: { download: download ? '1' : '0' }, responseType: 'blob',
    });
  }

  metadata(id: string, values: { title: string; artist: string; description: string; tags: string }) {
    return this.http.patch<void>(`/api/tracks/${id}`, values);
  }

  publish(id: string, versionId: string | null) {
    return this.http.patch<void>(`/api/tracks/${id}/publication`, { versionId });
  }

  addVersion(id: string, audio: File, note: string) {
    const form = new FormData();
    form.append('audio', audio);
    form.append('note', note);
    return this.http.post<Version>(`/api/tracks/${id}/versions`, form, { reportProgress: true, observe: 'events' });
  }

  seen(id: string, versionId: string) {
    return this.http.patch<void>(`/api/tracks/${id}/seen`, { versionId });
  }

  people(q: string) {
    return this.http.get<Person[]>('/api/people', { params: { q } });
  }

  friendships() {
    return this.http.get<Friendship[]>('/api/friendships');
  }

  invite(userId: string) {
    return this.http.post<{ id: string }>('/api/friendships', { userId });
  }

  accept(id: string) {
    return this.http.patch<void>(`/api/friendships/${id}`, { status: 'accepted' });
  }

  removeFriendship(id: string) {
    return this.http.delete<void>(`/api/friendships/${id}`);
  }

  activity() {
    return this.http.get<PublishedTrack[]>('/api/friends/activity');
  }

  share(id: string, friendId: string, message: string) {
    return this.http.post<void>(`/api/tracks/${id}/shares`, { friendId, message });
  }

  revoke(id: string, friendId: string) {
    return this.http.delete<void>(`/api/tracks/${id}/shares/${friendId}`);
  }

  shared() {
    return this.http.get<SharedTrack[]>('/api/shared');
  }

  reviews(id: string, versionId: string) {
    return this.http.get<Review[]>(`/api/tracks/${id}/versions/${versionId}/reviews`);
  }

  review(id: string, versionId: string, values: { text: string; second: number | null; parentId?: string }) {
    return this.http.post(`/api/tracks/${id}/versions/${versionId}/reviews`, values);
  }

  updateReview(id: string, versionId: string, reviewId: string, change: { text: string } | { resolved: boolean }) {
    return this.http.patch<void>(`/api/tracks/${id}/versions/${versionId}/reviews/${reviewId}`, change);
  }

  removeReview(id: string, versionId: string, reviewId: string) {
    return this.http.delete<void>(`/api/tracks/${id}/versions/${versionId}/reviews/${reviewId}`);
  }

  notifications() {
    return this.http.get<{ items: Notice[]; unread: number }>('/api/notifications');
  }

  read(id?: string) {
    return this.http.patch<void>(id ? `/api/notifications/${id}/read` : '/api/notifications/read', {});
  }
}
