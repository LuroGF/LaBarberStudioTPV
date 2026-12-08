import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SaleHistoryItem } from '../../../core/models/backoffice.model';
import { CashDrawer } from '../../../core/hardware/cash-drawer';
import { PosHeader } from '../../../shared/pos-header/pos-header/pos-header';
import { BackofficeStore } from '../../backoffice/backoffice-store';

@Component({
  selector: 'app-closing',
  imports: [PosHeader, CurrencyPipe, DatePipe, ReactiveFormsModule],
  templateUrl: './closing.html',
  styleUrl: './closing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Closing implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly cashDrawer = inject(CashDrawer);
  protected readonly store = inject(BackofficeStore);
  protected readonly drawerWorking = signal(false);
  protected readonly drawerMessage = signal<string | null>(null);
  protected readonly form = this.formBuilder.group({
    businessDate: [madridDateKey(new Date()), Validators.required],
    cashCountedEuros: [0, [Validators.required, Validators.min(0)]],
  });

  async ngOnInit(): Promise<void> {
    await this.store.load();
  }

  protected daySales(): SaleHistoryItem[] {
    const date = this.form.controls.businessDate.value;
    return this.store.sales().filter((sale) => madridDateKey(new Date(sale.paidAt)) === date);
  }

  protected dayTotal(): number {
    return this.daySales().reduce((total, sale) => total + sale.totalCents, 0);
  }

  protected dayByMethod(method: SaleHistoryItem['paymentMethod']): number {
    return this.daySales()
      .filter((sale) => sale.paymentMethod === method)
      .reduce((total, sale) => total + sale.totalCents, 0);
  }

  protected existingClosing() {
    const date = this.form.controls.businessDate.value;
    return this.store.closings().find((closing) => closing.businessDate === date) ?? null;
  }

  protected async closeDay(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.existingClosing()) return;
    const value = this.form.getRawValue();
    await this.store.closeDay(value.businessDate, Math.round(value.cashCountedEuros * 100));
  }

  protected async openDrawer(): Promise<void> {
    if (this.drawerWorking()) return;
    this.drawerWorking.set(true);
    const result = await this.cashDrawer.open();
    this.drawerMessage.set(
      result === 'opened'
        ? 'Cajón abierto.'
        : result === 'not-configured'
          ? 'El puente local del cajón todavía no está configurado.'
          : 'No se pudo contactar con el cajón. Comprueba la impresora o el puente local.',
    );
    this.drawerWorking.set(false);
  }
}

function madridDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Madrid',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
