import { Injectable } from '@angular/core';
import { createClient, SupabaseClient as SupabaseJsClient } from '@supabase/supabase-js';
import { supabaseConfig } from './supabase.config';

@Injectable({
  providedIn: 'root',
})
export class SupabaseClient {
  readonly configured = Boolean(supabaseConfig.url && supabaseConfig.anonKey);

  private readonly instance: SupabaseJsClient | null = this.configured
    ? createClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
      })
    : null;

  get optionalClient(): SupabaseJsClient | null {
    return this.instance;
  }

  get client(): SupabaseJsClient {
    if (!this.instance) {
      throw new Error('SUPABASE_NOT_CONFIGURED');
    }
    return this.instance;
  }
}
