import { Component, effect, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

const VOLUME_STORAGE_KEY = 'gpc_audio_volume';

@Component({
  selector: 'app-audio-controls',
  imports: [ReactiveFormsModule],
  templateUrl: './audio-controls.html',
  styleUrl: './audio-controls.css',
  host: { '(document:keydown)': 'onDocumentKey($event)' },
})
export class AudioControlsComponent {
  readonly player = input.required<HTMLAudioElement>();
  readonly downloadName = input('');
  protected readonly paused = signal(true);
  protected readonly duration = signal(0);
  protected readonly currentTime = signal(0);
  protected readonly speed = new FormControl(1, { nonNullable: true });
  protected readonly playbackRates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(value => ({
    value,
    label: String(value).replace('.', ',') + '×',
  }));
  protected readonly percent = signal(100);

  constructor() {
    this.speed.valueChanges.pipe(takeUntilDestroyed()).subscribe(rate => {
      this.player().playbackRate = rate;
    });

    effect(onCleanup => {
      const player = this.player();
      this.restoreVolume(player);
      const sync = () => {
        this.paused.set(player.paused);
        this.duration.set(Number.isFinite(player.duration) ? player.duration : 0);
        this.currentTime.set(player.currentTime);
        if (this.speed.value !== player.playbackRate) {
          this.speed.setValue(player.playbackRate, { emitEvent: false });
        }
        this.percent.set(player.muted ? 0 : Math.round(player.volume * 100));
      };
      const events = ['play', 'pause', 'ended', 'emptied', 'durationchange', 'timeupdate', 'ratechange', 'volumechange'];

      sync();
      events.forEach(event => player.addEventListener(event, sync));
      onCleanup(() => events.forEach(event => player.removeEventListener(event, sync)));
    });
  }

  protected togglePlayback(): void {
    const player = this.player();
    if (player.paused) {
      void player.play().catch(() => undefined);
    } else {
      player.pause();
    }
  }

  protected seek(seconds: number): void {
    if (this.duration() <= 0) return;
    this.player().currentTime = Math.max(0, Math.min(this.duration(), seconds));
  }

  protected toggleMute(): void {
    const player = this.player();
    const silent = player.muted || player.volume === 0;
    if (player.volume === 0) player.volume = 1;
    player.muted = !silent;
    this.saveVolume(player);
  }

  protected setVolume(percent: number): void {
    const player = this.player();
    if (percent > 0) player.volume = percent / 100;
    player.muted = percent === 0;
    this.saveVolume(player);
  }

  private restoreVolume(player: HTMLAudioElement): void {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(VOLUME_STORAGE_KEY) ?? 'null');
      if (saved && typeof saved === 'object' && 'volume' in saved && 'muted' in saved &&
          typeof saved.volume === 'number' && saved.volume > 0 && saved.volume <= 1 &&
          typeof saved.muted === 'boolean') {
        player.muted = saved.muted;
        player.volume = saved.volume;
      }
    } catch {
      // The player can still be used when storage is unavailable or invalid.
    }
  }

  private saveVolume(player: HTMLAudioElement): void {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, JSON.stringify({
        volume: player.volume,
        muted: player.muted,
      }));
    } catch {
      // The change still applies to the current player.
    }
  }

  protected onDocumentKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.composedPath().some(target =>
      target instanceof HTMLElement && (target.isContentEditable ||
        target.matches('input, textarea, select, [role="textbox"]') ||
        (event.key === ' ' && target.matches('button, a[href], summary, [role="button"]')))
    )) return;
    this.onPlaybackKey(event);
  }

  protected onPlaybackKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key) {
      case ' ':
        event.preventDefault();
        if (!event.repeat) this.togglePlayback();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        event.preventDefault();
        this.seek(this.player().currentTime + (event.key === 'ArrowLeft' ? -5 : 5));
        break;
    }
  }

  protected time(seconds: number): string {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }
}
