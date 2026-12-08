import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseClient } from '../supabase/supabase-client';
import { AuthStore } from './auth-store';

export const authGuard: CanActivateFn = async (_route, state) => {
  const supabase = inject(SupabaseClient);
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (!supabase.configured) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  await auth.ensureInitialized();
  return auth.isAuthenticated()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
