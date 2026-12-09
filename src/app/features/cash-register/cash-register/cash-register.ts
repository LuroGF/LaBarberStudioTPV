import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CashDrawer } from '../../../core/hardware/cash-drawer';
import { PaymentMethod } from '../../../core/models/pos.model';
import { BrandMark } from '../../../shared/brand-mark/brand-mark/brand-mark';
import { PosHeader } from '../../../shared/pos-header/pos-header/pos-header';
import { CashRegisterStore } from '../cash-register-store';

@Component({
  selector: 'app-cash-register',
  imports: [PosHeader, BrandMark, CurrencyPipe, DatePipe],
  templateUrl: './cash-register.html',
  styleUrl: './cash-register.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashRegister implements OnInit {
  protected readonly store = inject(CashRegisterStore);
  private readonly cashDrawer = inject(CashDrawer);
  protected readonly today = new Date();
  protected readonly paymentMethods: ReadonlyArray<{ value: PaymentMethod; label: string }> = [
    { value: 'cash', label: 'Efectivo' },
    { value: 'card', label: 'Tarjeta' },
    { value: 'bizum', label: 'Bizum' },
  ];
  protected readonly paymentDialog = signal<PaymentMethod | null>(null);
  protected readonly ticketPreviewOpen = signal(false);
  protected readonly paymentPending = signal(false);
  protected readonly cashReceived = signal('');
  protected readonly adjustmentDialog = signal<'manual' | 'discount' | null>(null);
  protected readonly adjustmentDescription = signal('');
  protected readonly adjustmentAmount = signal('');
  protected readonly drawerMessage = signal<string | null>(null);
  protected readonly drawerFallbackReady = signal(false);
  protected readonly cashReceivedCents = computed(() => {
    const value = Number(this.cashReceived().replace(',', '.'));
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : this.store.cartTotal();
  });
  protected readonly changeCents = computed(() =>
    Math.max(0, this.cashReceivedCents() - this.store.cartTotal()),
  );
  protected readonly cashReceivedValid = computed(
    () => this.cashReceivedCents() >= this.store.cartTotal(),
  );

  ngOnInit(): void {
    void this.store.loadToday();
  }

  protected time(startsAt: string): string {
    return new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Madrid',
    }).format(new Date(startsAt));
  }

  protected paymentMethodLabel(method: PaymentMethod): string {
    return this.paymentMethods.find((item) => item.value === method)?.label ?? method;
  }

  protected selectPaymentMethod(method: PaymentMethod): void {
    this.store.setPaymentMethod(method);
    this.drawerMessage.set(null);
    this.drawerFallbackReady.set(false);
  }

  protected openPaymentDialog(): void {
    if (!this.store.canCharge()) return;
    this.cashReceived.set('');
    this.drawerMessage.set(null);
    this.drawerFallbackReady.set(false);
    this.paymentDialog.set(this.store.paymentMethod());
  }

  protected closePaymentDialog(): void {
    if (this.paymentPending()) return;
    this.paymentDialog.set(null);
  }

  protected updateCashReceived(event: Event): void {
    this.cashReceived.set((event.target as HTMLInputElement).value);
  }

  protected setCashReceivedCents(amountCents: number): void {
    this.cashReceived.set((amountCents / 100).toFixed(2));
  }

  protected updateWalkInCustomer(field: 'name' | 'phone', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.store.setWalkInCustomer(
      field === 'name' ? value : this.store.walkInCustomerName(),
      field === 'phone' ? value : this.store.walkInCustomerPhone(),
    );
  }

  protected openAdjustmentDialog(mode: 'manual' | 'discount'): void {
    this.adjustmentDescription.set(mode === 'discount' ? 'Descuento comercial' : 'Servicio libre');
    this.adjustmentAmount.set('');
    this.adjustmentDialog.set(mode);
  }

  protected closeAdjustmentDialog(): void {
    this.adjustmentDialog.set(null);
  }

  protected updateAdjustment(field: 'description' | 'amount', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'description') this.adjustmentDescription.set(value);
    else this.adjustmentAmount.set(value);
  }

  protected applyAdjustment(): void {
    const amount = Number(this.adjustmentAmount().replace(',', '.'));
    const amountCents = Number.isFinite(amount) ? Math.round(amount * 100) : 0;
    const mode = this.adjustmentDialog();
    if (!mode || amountCents <= 0) return;
    if (mode === 'manual') this.store.addManualItem(this.adjustmentDescription(), amountCents);
    else this.store.applyDiscount(this.adjustmentDescription(), amountCents);
    this.closeAdjustmentDialog();
  }

  protected async confirmPayment(): Promise<void> {
    const method = this.paymentDialog();
    if (!method || this.paymentPending()) return;
    if (method === 'cash' && !this.cashReceivedValid()) return;
    this.paymentPending.set(true);

    if (method === 'cash' && !this.drawerFallbackReady()) {
      const drawerResult = await this.cashDrawer.open();
      if (drawerResult !== 'opened') {
        this.drawerFallbackReady.set(true);
        this.drawerMessage.set(
          drawerResult === 'not-configured'
            ? 'El cajón todavía no está configurado. Ábrelo manualmente para continuar.'
            : 'No se pudo contactar con el cajón. Ábrelo manualmente y continúa.',
        );
        this.paymentPending.set(false);
        return;
      }
    }

    await this.store.chargeCurrent();
    this.paymentPending.set(false);
    if (this.store.receipt()) this.paymentDialog.set(null);
  }

  protected openTicketPreview(): void {
    if (this.store.cartTotal() > 0) this.ticketPreviewOpen.set(true);
  }

  protected closeTicketPreview(): void {
    this.ticketPreviewOpen.set(false);
  }

  protected printReceipt(): void {
    window.print();
  }
}
