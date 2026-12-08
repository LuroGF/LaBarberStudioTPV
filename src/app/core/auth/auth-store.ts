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

  async signIn(email: string, password: string): Promise<boolean> {
    const client = this.supabase.optionalClient;
    if (!client) {
      this.statusState.set('demo');
      this.errorState.set('Configura Supabase antes de iniciar sesión.');
      return false;
    }

    this.statusState.set('loading');
    this.errorState.set(null);
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      this.statusState.set('anonymous');
      this.errorState.set('El correo o la contraseña no son correctos.');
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
