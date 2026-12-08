import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth-guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Acceso | La Barber Studio',
    loadComponent: () =>
      import('./features/auth/login/login').then((module) => module.Login),
  },
  {
    path: '',
    title: 'Caja | La Barber Studio',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/cash-register/cash-register/cash-register').then(
        (module) => module.CashRegister,
      ),
  },
  {
    path: 'ventas',
    title: 'Ventas y facturas | La Barber Studio',
    canActivate: [authGuard],
    loadComponent: () => import('./features/sales/sales/sales').then((module) => module.Sales),
  },
  {
    path: 'cierre',
    title: 'Cierre de caja | La Barber Studio',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/closing/closing/closing').then((module) => module.Closing),
  },
  { path: '**', redirectTo: '' },
];
