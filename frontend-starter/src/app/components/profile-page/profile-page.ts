import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { errorMessage } from '../../shared/services/workshop.service';
import { ProfileAvatarComponent } from '../profile-avatar/profile-avatar';

@Component({
  imports: [ReactiveFormsModule, DatePipe, ProfileAvatarComponent],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePageComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');
  readonly photo = signal<string | null>(null);
  readonly photoBusy = signal(false);
  readonly photoError = signal('');
  readonly photoStatus = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => this.setPhoto(null));
  }

  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    pseudo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(32)] }),
    bio: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(240)] }),
  });

  get name() {
    return this.form.controls.name;
  }

  ngOnInit(): void {
    // Si un utilisateur est déjà en mémoire, pré-remplir le champ de formulaire
    const current = this.auth.currentUser();
    if (current) {
      this.form.setValue({ name: current.name, pseudo: current.pseudo ?? '', bio: current.bio ?? '' });
    }
    // Chargement systématique du profil à jour depuis l'API /api/users/me
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.auth.profile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (user) => {
        this.loading.set(false);
        console.debug('[ProfilePage] Profil chargé', user.id);
        this.form.setValue({ name: user.name, pseudo: user.pseudo ?? '', bio: user.bio ?? '' });
        if (user.hasPhoto) this.loadPhoto();
        else this.setPhoto(null);
      },
      error: (error: { error?: { message?: string } }) => {
        this.loading.set(false);
        console.error('[ProfilePage] Chargement impossible', error);
        this.errorMessage.set(error.error?.message ?? 'Impossible de charger le profil.');
      },
    });
  }

  save(): void {
    if (this.loading() || this.saving() || this.photoBusy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const { name, pseudo, bio } = this.form.getRawValue();
    this.auth.update(name, { pseudo, bio }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (user) => {
        this.saving.set(false);
        console.debug('[ProfilePage] Profil enregistré', user.id);
        this.successMessage.set('Profil mis à jour.');
      },
      error: (error: { error?: { message?: string } }) => {
        this.saving.set(false);
        console.error('[ProfilePage] Enregistrement impossible', error);
        this.errorMessage.set(error.error?.message ?? 'Impossible de mettre à jour le profil.');
      },
    });
  }

  choosePhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.photoBusy() || this.loading() || this.saving()) return;

    this.photoError.set('');
    this.photoStatus.set('');
    const accepted = ['image/jpeg', 'image/png', 'image/webp'];
    if (file.size === 0 || file.size > 2 * 1024 * 1024 || (file.type && !accepted.includes(file.type))) {
      this.photoError.set('Choisis une image JPG, PNG ou WebP de 2 Mo maximum.');
      return;
    }

    this.photoBusy.set(true);
    this.auth.uploadProfilePhoto(file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.photoStatus.set('Photo enregistrée.');
        this.loadPhoto();
      },
      error: (error: unknown) => this.failPhoto(error, 'Impossible d’enregistrer la photo.'),
    });
  }

  removePhoto(): void {
    if (this.photoBusy() || this.loading() || this.saving()) return;
    this.photoBusy.set(true);
    this.photoStatus.set('');
    this.photoError.set('');
    this.auth.deleteProfilePhoto().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.setPhoto(null);
        this.photoStatus.set('Photo supprimée.');
        this.photoBusy.set(false);
      },
      error: (error: unknown) => this.failPhoto(error, 'Impossible de supprimer la photo.'),
    });
  }

  private loadPhoto(): void {
    this.photoBusy.set(true);
    this.photoError.set('');
    this.auth.profilePhoto().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: photo => { this.setPhoto(photo); this.photoBusy.set(false); },
      error: (error: unknown) => this.failPhoto(error, 'Impossible de charger la photo.'),
    });
  }

  private setPhoto(blob: Blob | null): void {
    const previous = this.photo();
    if (previous) URL.revokeObjectURL(previous);
    this.photo.set(blob ? URL.createObjectURL(blob) : null);
  }

  private failPhoto(error: unknown, fallback: string): void {
    this.photoError.set(errorMessage(error, fallback));
    this.photoBusy.set(false);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
