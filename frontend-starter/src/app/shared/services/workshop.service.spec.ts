import '@angular/compiler';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injector } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { errorMessage, WorkshopService } from './workshop.service';

describe('WorkshopService', () => {
  const http = {
    get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(),
  };
  const service = Injector.create({
    providers: [{ provide: HttpClient, useValue: http }, WorkshopService],
  }).get(WorkshopService);

  beforeEach(() => {
    vi.clearAllMocks();
    for (const method of Object.values(http)) method.mockReturnValue(of(null));
  });

  it('envoie la recherche publique et la pagination au serveur', () => {
    service.discover('Nord', 'indie', 2).subscribe();
    expect(http.get).toHaveBeenCalledWith('/api/catalogue', { params: { q: 'Nord', tag: 'indie', page: 2, limit: 9 } });
  });

  it('charge la page des publications du profil à partir de son identifiant', () => {
    service.artist('artist-id', 2).subscribe();
    expect(http.get).toHaveBeenCalledWith('/api/artists/artist-id', { params: { page: 2, limit: 9 } });
  });

  it('utilise une URL publique dédiée et demande les fichiers privés en Blob', () => {
    expect(service.audioPath('track', 'v2', true)).toBe('/api/catalogue/track/versions/v2/audio');
    service.audio('track', 'v1', true).subscribe();
    expect(http.get).toHaveBeenCalledWith('/api/tracks/track/versions/v1/audio', {
      params: { download: '1' }, responseType: 'blob',
    });
  });

  it('envoie le fichier et la note de version en multipart avec suivi de progression', () => {
    const file = new File(['audio'], 'v2.mp3', { type: 'audio/mpeg' });
    service.addVersion('track', file, 'Second mix').subscribe();
    const [url, form, options] = http.post.mock.calls[0];
    expect(url).toBe('/api/tracks/track/versions');
    expect(form.get('note')).toBe('Second mix');
    expect(form.get('audio').name).toBe('v2.mp3');
    expect(options).toEqual({ reportProgress: true, observe: 'events' });
  });

  it('conserve le repère zéro et associe la réponse à la version', () => {
    service.review('track', 'v2', { text: 'Début', second: 0 }).subscribe();
    expect(http.post).toHaveBeenCalledWith('/api/tracks/track/versions/v2/reviews', { text: 'Début', second: 0 });
    service.review('track', 'v2', { text: 'Merci', second: null, parentId: 'review' }).subscribe();
    expect(http.post).toHaveBeenLastCalledWith('/api/tracks/track/versions/v2/reviews', { text: 'Merci', second: null, parentId: 'review' });
  });

  it('distingue le retrait d’une publication et la révocation d’un partage', () => {
    service.publish('track', null).subscribe();
    service.revoke('track', 'friend').subscribe();
    expect(http.patch).toHaveBeenCalledWith('/api/tracks/track/publication', { versionId: null });
    expect(http.delete).toHaveBeenCalledWith('/api/tracks/track/shares/friend');
  });

  it('envoie les actions de relation et de marquage à leurs routes', () => {
    service.invite('person').subscribe();
    service.accept('invitation').subscribe();
    service.read('notice').subscribe();
    service.read().subscribe();
    expect(http.post).toHaveBeenCalledWith('/api/friendships', { userId: 'person' });
    expect(http.patch).toHaveBeenCalledWith('/api/friendships/invitation', { status: 'accepted' });
    expect(http.patch).toHaveBeenCalledWith('/api/notifications/notice/read', {});
    expect(http.patch).toHaveBeenCalledWith('/api/notifications/read', {});
  });

  it('affiche un message utile si une URL privée répond 404 en mode Blob', () => {
    const response = new HttpErrorResponse({ status: 404, error: new Blob() });
    expect(errorMessage(response, 'Erreur')).toContain('accès a été retiré');
  });
});
