import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../supabase/supabase-client';
import { AuthStore } from './auth-store';

describe('AuthStore', () => {
  it('uses demo mode when Supabase is not configured', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseClient,
          useValue: { configured: false, optionalClient: null },
        },
      ],
    });
    const store = TestBed.inject(AuthStore);

    await store.ensureInitialized();

    expect(store.status()).toBe('demo');
    expect(store.isDemo()).toBe(true);
    expect(store.isAuthenticated()).toBe(false);
  });
});
