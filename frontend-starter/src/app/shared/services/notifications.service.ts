import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, merge, Observable, retry, Subject, switchMap, timer } from 'rxjs';
import { Notice } from '../models/workshop.model';
import { AuthService } from './auth.service';
import { errorMessage, WorkshopService } from './workshop.service';

export function noticeLabel(notice: Notice): string {
  const actor = notice.actorName;
  switch (notice.kind) {
    case 'invite': return actor ? `${actor} t’a envoyé une demande d’ami.` : 'Tu as reçu une demande d’ami.';
    case 'accepted': return actor ? `${actor} a accepté ta demande d’ami.` : 'Une de tes demandes d’ami a été acceptée.';
    case 'share': return 'Une maquette a été partagée avec toi.';
    case 'version': return 'Une maquette partagée a reçu une nouvelle version.';
    case 'reply': return 'Une réponse a été ajoutée à une discussion.';
    case 'review': return 'Tu as reçu un retour sur une maquette.';
  }
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(WorkshopService);
  private readonly refresh = new Subject<void>();
  readonly items = signal<Notice[]>([]);
  readonly unread = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly marking = signal(false);

  constructor() {
    toObservable(this.auth.token).pipe(
      switchMap(token => {
        this.items.set([]);
        this.unread.set(0);
        this.error.set('');
        this.loading.set(Boolean(token));
        this.marking.set(false);
        if (!token) return EMPTY;

        return merge(this.refresh, timer(0, 30_000), this.connect(token)).pipe(
          switchMap(() => this.api.notifications().pipe(catchError((error: unknown) => {
            this.error.set(errorMessage(error, 'Impossible de charger les notifications.'));
            this.loading.set(false);
            return EMPTY;
          }))),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(({ items, unread }) => {
      this.items.set(items);
      this.unread.set(unread);
      this.loading.set(false);
      this.error.set('');
    });
  }

  mark(id?: string): void {
    const token = this.auth.token();
    if (!token || this.marking()) return;
    this.marking.set(true);
    this.api.read(id).subscribe({
      next: () => {
        if (this.auth.token() !== token) return;
        this.marking.set(false);
        this.refresh.next();
      },
      error: (error: unknown) => {
        if (this.auth.token() !== token) return;
        this.marking.set(false);
        this.error.set(errorMessage(error, 'Impossible de marquer la notification comme lue.'));
      },
    });
  }

  private connect(token: string): Observable<void> {
    return new Observable<void>(subscriber => {
      const abort = new AbortController();
      const readStream = async () => {
        const response = await fetch('/api/notifications/stream', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: abort.signal,
        });
        if (!response.ok || !response.body) throw new Error('Flux de notifications indisponible');

        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) throw new Error('Flux de notifications fermé');
          buffer += value;
          const messages = buffer.split('\n\n');
          buffer = messages.pop() ?? '';
          for (const message of messages) {
            if (message === 'data: refresh') subscriber.next();
          }
        }
      };
      void readStream().catch(error => {
        if (!abort.signal.aborted) subscriber.error(error);
      });
      return () => abort.abort();
    }).pipe(retry({ delay: 3000 }));
  }
}
