import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPageComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly error = signal('');
  readonly loading = signal(false);

  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  get email() {
    return this.form.controls.email;
  }

  get password() {
    return this.form.controls.password;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.error.set('');
    this.loading.set(true);
    const values = this.form.getRawValue();

    this.auth.login(values.email, values.password).subscribe({
      next: () => {
        this.loading.set(false);
        console.debug('[LoginPage] Connexion réussie');
        const artist = this.route.snapshot.queryParamMap.get('artist');
        if (artist && /^[a-f\d]{24}$/i.test(artist)) {
          void this.router.navigate(['/artistes', artist]);
        } else {
          void this.router.navigateByUrl('/tracks');
        }
      },
      error: (error: { error?: { message?: string } }) => {
        this.loading.set(false);
        console.error('[LoginPage] Échec de connexion', error);
        this.error.set(error.error?.message ?? 'Identifiants incorrects ou serveur indisponible');
      },
    });
  }
}
