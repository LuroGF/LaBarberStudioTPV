import { computed, inject, Injectable, signal } from '@angular/core';
import { SupabaseClient } from '../supabase/supabase-client';

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'anonymous' | 'demo';

@Injectable({
  providedIn: 'root',
})
export class AuthStore {
  private readonly supabase = inject(SupabaseClient);
  private readonly statusState = signal<AuthStatus>('idle');
  private readonly userEmailState = signal<string | null>(null);
  private readonly profileNameState = signal<string | null>(null);
  private readonly errorState = signal<string | null>(null);
  private initialization: Promise<void> | null = null;

  readonly status = this.statusState.asReadonly();
  readonly userEmail = this.userEmailState.asReadonly();
  readonly profileName = this.profileNameState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly isAuthenticated = computed(() => this.statusState() === 'authenticated');
  readonly isDemo = computed(() => this.statusState() === 'demo');

  ensureInitialized(): Promise<void> {
    if (!this.initialization) this.initialization = this.loadCurrentUser();
    return this.initialization;
  }

  async signIn(username: string, password: string): Promise<boolean> {
    const client = this.supabase.optionalClient;
    if (!client) {
      this.statusState.set('demo');
      this.errorState.set('Configura Supabase antes de iniciar sesión.');
      return false;
    }

    this.statusState.set('loading');
    this.errorState.set(null);
    let response: Response;
    try {
      response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
    } catch {
      this.statusState.set('anonymous');
      this.errorState.set('No se pudo contactar con el servicio de acceso.');
      return false;
    }

    const payload = (await response.json().catch(() => null)) as
      | { accessToken?: unknown; refreshToken?: unknown }
      | null;
    if (
      !response.ok ||
      typeof payload?.accessToken !== 'string' ||
      typeof payload.refreshToken !== 'string'
    ) {
      this.statusState.set('anonymous');
      this.errorState.set(
        response.status === 503
          ? 'El acceso por usuario todavía no está configurado en Vercel.'
          : 'El usuario o la contraseña no son correctos.',
      );
      return false;
    }

    const { error } = await client.auth.setSession({
      access_token: payload.accessToken,
      refresh_token: payload.refreshToken,
    });
    if (error) {
      this.statusState.set('anonymous');
      this.errorState.set('No se pudo iniciar la sesión del TPV.');
      return false;
    }

    await this.loadCurrentUser();
    return this.isAuthenticated();
  }

  async signOut(): Promise<void> {
    const client = this.supabase.optionalClient;
    if (client) await client.auth.signOut();
    this.userEmailState.set(null);
    this.profileNameState.set(null);
    this.statusState.set(this.supabase.configured ? 'anonymous' : 'demo');
  }

  private async loadCurrentUser(): Promise<void> {
    const client = this.supabase.optionalClient;
    if (!client) {
      this.statusState.set('demo');
      return;
    }

    this.statusState.set('loading');
    this.errorState.set(null);
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) {
      this.statusState.set('anonymous');
      return;
    }

    const profileResult = await client
      .from('profiles')
      .select('role, full_name')
      .eq('id', data.user.id)
      .maybeSingle();
    const profile = profileResult.data as { role?: unknown; full_name?: unknown } | null;
    if (profileResult.error || profile?.role !== 'admin') {
      await client.auth.signOut();
      this.statusState.set('anonymous');
      this.errorState.set('Este usuario no tiene acceso administrativo al TPV.');
      return;
    }

    this.userEmailState.set(data.user.email ?? null);
    this.profileNameState.set(typeof profile.full_name === 'string' ? profile.full_name : null);
    this.statusState.set('authenticated');
  }
}
