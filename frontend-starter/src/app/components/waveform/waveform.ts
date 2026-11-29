import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

export interface WaveformMarker {
  id: string;
  second: number;
  resolved?: boolean;
  label?: string;
}

@Component({
  selector: 'app-waveform',
  templateUrl: './waveform.html',
  styleUrl: './waveform.css',
})
export class WaveformComponent {
  readonly src = input.required<string>();
  readonly duration = input(0);
  readonly currentTime = input(0);
  readonly markers = input<WaveformMarker[]>([]);
  readonly seek = output<number>();

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly decoded = signal(0);
  private readonly ready = signal(false);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly total = computed(() => this.duration() || this.decoded());
  private peaks: number[] = [];
  private loadedSrc = '';
  private request?: AbortController;
  private audioContext?: AudioContext;
  private resizeObserver?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      this.ready.set(true);
      this.observeResize();
      this.draw();
    });

    effect(() => {
      const src = this.src();
      this.currentTime();
      this.duration();
      this.markers();
      this.ready();

      if (!src) {
        this.peaks = [];
        untracked(() => {
          this.loadedSrc = '';
          this.decoded.set(0);
          this.loading.set(false);
          this.error.set(false);
        });
        this.draw();
        return;
      }

      if (src !== this.loadedSrc) {
        untracked(() => void this.load(src));
      } else {
        this.draw();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.request?.abort();
      this.resizeObserver?.disconnect();
      void this.audioContext?.close().catch(() => undefined);
    });
  }

  onClick(event: MouseEvent): void {
    const canvas = this.canvas()?.nativeElement;
    const total = this.total();
    if (!canvas || total <= 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    this.seek.emit(ratio * total);
  }

  onKeydown(event: KeyboardEvent): void {
    const total = this.total();
    if (total <= 0) return;
    const current = this.currentTime();
    const step = event.shiftKey ? 1 : 5;
    let target: number | null = null;
    switch (event.key) {
      case 'ArrowLeft': target = current - step; break;
      case 'ArrowRight': target = current + step; break;
      case 'Home': target = 0; break;
      case 'End': target = total; break;
      case 'PageDown': target = current - 15; break;
      case 'PageUp': target = current + 15; break;
    }
    if (target === null) return;
    event.preventDefault();
    this.seek.emit(Math.min(total, Math.max(0, target)));
  }

  go(second: number, event: Event): void {
    event.stopPropagation();
    this.seek.emit(second);
  }

  position(second: number): number | null {
    const total = this.total();
    if (total <= 0) return null;
    return Math.min(100, Math.max(0, second / total * 100));
  }

  time(value: number): string {
    const seconds = Math.max(0, Math.floor(value));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  private async load(src: string): Promise<void> {
    this.request?.abort();
    const controller = new AbortController();
    this.request = controller;
    this.loadedSrc = src;
    this.peaks = [];
    this.decoded.set(0);
    this.error.set(false);
    this.loading.set(true);
    this.draw();

    try {
      const response = await fetch(src, { signal: controller.signal });
      if (!response.ok) throw new Error(`Audio ${response.status}`);
      const data = await response.arrayBuffer();
      if (controller.signal.aborted) return;
      const buffer = await this.context().decodeAudioData(data);
      if (controller.signal.aborted) return;
      this.decoded.set(buffer.duration);
      this.peaks = this.computePeaks(buffer.getChannelData(0), 220);
      this.loading.set(false);
      this.draw();
    } catch {
      if (controller.signal.aborted) return;
      this.loading.set(false);
      this.error.set(true);
      this.draw();
    }
  }

  private context(): AudioContext {
    if (this.audioContext) return this.audioContext;
    if (typeof AudioContext === 'undefined') throw new Error('AudioContext indisponible');
    this.audioContext = new AudioContext();
    return this.audioContext;
  }

  private computePeaks(samples: Float32Array, count: number): number[] {
    const size = Math.max(1, Math.floor(samples.length / count));
    const peaks: number[] = [];
    for (let index = 0; index < count; index += 1) {
      const start = index * size;
      const end = Math.min(samples.length, start + size);
      let sum = 0;
      for (let cursor = start; cursor < end; cursor += 1) {
        const value = samples[cursor];
        sum += value * value;
      }
      peaks.push(Math.sqrt(sum / Math.max(1, end - start)));
    }
    const max = Math.max(...peaks, 0.0001);
    return peaks.map(peak => Math.pow(peak / max, 0.8));
  }

  private draw(): void {
    if (!this.ready()) return;
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
    }

    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const styles = getComputedStyle(this.host.nativeElement);
    const base = styles.getPropertyValue('--wave-base').trim() || '#5a6c82';
    const played = styles.getPropertyValue('--wave-played').trim() || '#e3f284';
    const playhead = styles.getPropertyValue('--wave-playhead').trim() || '#fff';
    const grid = styles.getPropertyValue('--wave-grid').trim() || '#34475e';
    const middle = height / 2;
    const total = this.total();
    const progress = total > 0 ? Math.min(1, Math.max(0, this.currentTime() / total)) : 0;
    const progressX = width * progress;

    context.fillStyle = grid;
    context.fillRect(0, middle, width, 1);

    if (this.peaks.length) {
      const amplitudeMax = Math.max(2, middle - 8);
      const points = this.peaks.map((peak, index) => ({
        x: this.peaks.length === 1 ? 0 : index / (this.peaks.length - 1) * width,
        y: Math.max(1, peak * amplitudeMax),
      }));
      const trace = (): void => {
        context.beginPath();
        context.moveTo(0, middle);
        for (const point of points) context.lineTo(point.x, middle - point.y);
        for (let index = points.length - 1; index >= 0; index -= 1) {
          const point = points[index];
          context.lineTo(point.x, middle + point.y);
        }
        context.closePath();
      };

      trace();
      context.fillStyle = base;
      context.fill();

      if (progressX > 0) {
        context.save();
        context.beginPath();
        context.rect(0, 0, progressX, height);
        context.clip();
        trace();
        context.fillStyle = played;
        context.fill();
        context.restore();
      }

      context.globalAlpha = 0.35;
      context.fillStyle = grid;
      context.fillRect(0, middle, width, 1);
      context.globalAlpha = 1;
    } else {
      context.fillStyle = base;
      context.fillRect(0, middle - 1, width, 2);
    }

    if (total > 0 && progress > 0) {
      context.fillStyle = playhead;
      context.fillRect(Math.min(width - 1, Math.max(0, progressX)), 0, 2, height);
    }
  }

  private observeResize(): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(this.host.nativeElement);
  }
}
