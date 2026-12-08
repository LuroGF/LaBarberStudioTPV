import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth-store';
import { SupabaseClient } from '../../../core/supabase/supabase-client';
import { BrandMark } from '../../../shared/brand-mark/brand-mark/brand-mark';

@Component({
  selector: 'app-login',
  imports: [BrandMark, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthStore);
  protected readonly supabase = inject(SupabaseClient);
  protected readonly submitting = signal(false);
  protected readonly form = this.formBuilder.group({
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{3,32}$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    const { username, password } = this.form.getRawValue();
    const success = await this.auth.signIn(username.trim().toLowerCase(), password);
    this.submitting.set(false);
    if (!success) return;

    const requested = this.route.snapshot.queryParamMap.get('returnUrl');
    const destination = requested?.startsWith('/') && !requested.startsWith('//') ? requested : '/';
    await this.router.navigateByUrl(destination);
  }
}
