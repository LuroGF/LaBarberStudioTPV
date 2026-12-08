import { computed, inject, Injectable, signal } from '@angular/core';
import {
  PaymentMethod,
  PosAppointment,
  PosCartLine,
  PosPayment,
  PosService,
  ReceiptPreview,
} from '../../core/models/pos.model';
import { AppointmentsRepository } from './appointments-repository';

const demoServices: PosService[] = [
  { id: 'service-cut', name: 'Corte de pelo', priceCents: 1600, durationMinutes: 40 },
  { id: 'service-beard', name: 'Arreglo de barba', priceCents: 1200, durationMinutes: 20 },
  { id: 'service-combo', name: 'Corte + barba', priceCents: 2400, durationMinutes: 60 },
];

@Injectable({ providedIn: 'root' })
export class CashRegisterStore {
  private readonly repository = inject(AppointmentsRepository);
  private readonly appointmentsState = signal<PosAppointment[]>([
    demoAppointment(
      'appointment-1',
      'service-cut',
      '09:30',
      'Carlos Martín',
      'Corte de pelo',
      1600,
    ),
    demoAppointment(
      'appointment-2',
      'service-combo',
      '10:15',
      'Javier Sánchez',
      'Corte + barba',
      2400,
    ),
    {
      ...demoAppointment(
        'appointment-3',
        'service-beard',
        '11:00',
        'Miguel Torres',
        'Arreglo de barba',
        1200,
      ),
      status: 'completed',
      paymentStatus: 'paid',
    },
    demoAppointment('appointment-4', 'service-cut', '12:30', 'Daniel Ruiz', 'Corte de pelo', 1600),
  ]);
  private readonly paymentsState = signal<PosPayment[]>([
    {
      id: 'payment-1',
      appointmentId: 'appointment-3',
      amountCents: 1200,
      method: 'card',
      paidAt: '2026-11-21T11:25:00+01:00',
    },
  ]);
  private readonly selectedAppointmentIdState = signal<string | null>('appointment-2');
  private readonly walkInState = signal(false);
  private readonly walkInCustomerNameState = signal('');
  private readonly walkInCustomerPhoneState = signal('');
  private readonly cartState = signal<PosCartLine[]>([
    appointmentLine(
      demoAppointment(
        'appointment-2',
        'service-combo',
        '10:15',
        'Javier Sánchez',
        'Corte + barba',
        2400,
      ),
    ),
  ]);
  private readonly requestIdState = signal(createRequestId());
  private readonly paymentMethodState = signal<PaymentMethod>('card');
  private readonly receiptState = signal<ReceiptPreview | null>(null);
  private readonly servicesState = signal<PosService[]>(demoServices);
  private readonly modeState = signal<'demo' | 'live'>('demo');
  private readonly loadingState = signal(false);
  private readonly chargingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly appointments = this.appointmentsState.asReadonly();
  readonly payments = this.paymentsState.asReadonly();
  readonly services = this.servicesState.asReadonly();
  readonly cart = this.cartState.asReadonly();
  readonly mode = this.modeState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly charging = this.chargingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly paymentMethod = this.paymentMethodState.asReadonly();
  readonly walkInCustomerName = this.walkInCustomerNameState.asReadonly();
  readonly walkInCustomerPhone = this.walkInCustomerPhoneState.asReadonly();
  readonly receipt = this.receiptState.asReadonly();
  readonly selectedAppointment = computed(
    () =>
      this.appointmentsState().find(
        (appointment) => appointment.id === this.selectedAppointmentIdState(),
      ) ?? null,
  );
  readonly saleMode = computed<'appointment' | 'walk-in' | null>(() =>
    this.walkInState() ? 'walk-in' : this.selectedAppointment() ? 'appointment' : null,
  );
  readonly cartTotal = computed(() =>
    this.cartState().reduce((total, line) => total + line.totalCents, 0),
  );
  readonly canCharge = computed(
    () => this.saleMode() !== null && this.cartTotal() > 0 && !this.chargingState(),
  );
  readonly pendingCount = computed(
    () =>
      this.appointmentsState().filter((appointment) => appointment.paymentStatus === 'pending')
        .length,
  );
  readonly collectedTotal = computed(() =>
    this.paymentsState().reduce((total, payment) => total + payment.amountCents, 0),
  );
  readonly collectedByMethod = computed(() => {
    const totals = { cash: 0, card: 0, bizum: 0, unknown: 0 };
    for (const payment of this.paymentsState()) totals[payment.method] += payment.amountCents;
    return totals;
  });

  async loadToday(): Promise<void> {
    if (!this.repository.configured) return;
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      const data = await this.repository.loadToday();
      this.appointmentsState.set(data.appointments);
      this.servicesState.set(data.services);
      this.paymentsState.set(
        data.appointments
          .filter((appointment) => appointment.paymentStatus === 'paid')
          .map((appointment) => ({
            id: `existing-${appointment.id}`,
            appointmentId: appointment.id,
            amountCents: appointment.priceCents,
            method: 'unknown' as const,
            paidAt: appointment.startsAt,
          })),
      );
      this.modeState.set('live');
      const firstPending = data.appointments.find(
        (appointment) => appointment.paymentStatus === 'pending',
      );
      if (firstPending) this.prepareAppointment(firstPending);
      else this.cancelCurrentSale();
    } catch {
      this.errorState.set(
        'No se pudieron cargar las citas. Comprueba la sesión y la configuración de Supabase.',
      );
    } finally {
      this.loadingState.set(false);
    }
  }

  selectAppointment(id: string): void {
    const appointment = this.appointmentsState().find((item) => item.id === id);
    if (!appointment || appointment.paymentStatus === 'paid') return;
    this.prepareAppointment(appointment);
  }

  beginWalkIn(): void {
    this.selectedAppointmentIdState.set(null);
    this.walkInState.set(true);
    this.cartState.set([]);
    this.walkInCustomerNameState.set('');
    this.walkInCustomerPhoneState.set('');
    this.requestIdState.set(createRequestId());
    this.receiptState.set(null);
    this.errorState.set(null);
  }

  cancelCurrentSale(): void {
    this.selectedAppointmentIdState.set(null);
    this.walkInState.set(false);
    this.cartState.set([]);
    this.walkInCustomerNameState.set('');
    this.walkInCustomerPhoneState.set('');
    this.receiptState.set(null);
  }

  addService(serviceId: string): void {
    if (this.saleMode() === null) this.beginWalkIn();
    const service = this.servicesState().find((item) => item.id === serviceId);
    if (!service) return;
    this.cartState.update((lines) => {
      const existing = lines.find((line) => line.removable && line.serviceId === service.id);
      if (!existing) {
        return [
          ...lines,
          {
            key: `service-${service.id}`,
            serviceId: service.id,
            kind: 'service',
            description: service.name,
            quantity: 1,
            unitPriceCents: service.priceCents,
            totalCents: service.priceCents,
            removable: true,
          },
        ];
      }
      return lines.map((line) =>
        line.key === existing.key
          ? {
              ...line,
              quantity: line.quantity + 1,
              totalCents: line.totalCents + line.unitPriceCents,
            }
          : line,
      );
    });
  }

  serviceQuantity(serviceId: string): number {
    return this.cartState().find((line) => line.serviceId === serviceId)?.quantity ?? 0;
  }

  setWalkInCustomer(name: string, phone: string): void {
    this.walkInCustomerNameState.set(name.slice(0, 120));
    this.walkInCustomerPhoneState.set(phone.slice(0, 30));
  }

  addManualItem(description: string, amountCents: number): void {
    if (this.saleMode() === null) this.beginWalkIn();
    const cleanDescription = description.trim().slice(0, 120) || 'Servicio libre';
    if (!Number.isInteger(amountCents) || amountCents <= 0) return;
    this.cartState.update((lines) => [
      ...lines,
      {
        key: `manual-${createRequestId()}`,
        serviceId: null,
        kind: 'manual',
        description: cleanDescription,
        quantity: 1,
        unitPriceCents: amountCents,
        totalCents: amountCents,
        removable: true,
      },
    ]);
  }

  applyDiscount(description: string, amountCents: number): void {
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents >= this.cartTotal()) return;
    const cleanDescription = description.trim().slice(0, 120) || 'Descuento comercial';
    this.cartState.update((lines) => [
      ...lines.filter((line) => line.kind !== 'discount'),
      {
        key: `discount-${createRequestId()}`,
        serviceId: null,
        kind: 'discount',
        description: cleanDescription,
        quantity: 1,
        unitPriceCents: -amountCents,
        totalCents: -amountCents,
        removable: true,
      },
    ]);
  }

  removeService(key: string): void {
    this.cartState.update((lines) =>
      lines.flatMap((line) => {
        if (line.key !== key || !line.removable) return [line];
        if (line.quantity === 1) return [];
        return [
          {
            ...line,
            quantity: line.quantity - 1,
            totalCents: line.totalCents - line.unitPriceCents,
          },
        ];
      }),
    );
  }

  setPaymentMethod(method: PaymentMethod): void {
    this.paymentMethodState.set(method);
  }

  async chargeCurrent(): Promise<void> {
    if (!this.canCharge()) return;
    const appointment = this.selectedAppointment();
    const method = this.paymentMethodState();
    const lines = this.cartState();
    const total = this.cartTotal();
    const walkInName = this.walkInCustomerNameState().trim();
    const walkInPhone = this.walkInCustomerPhoneState().trim();
    const customerName = appointment?.customerName ?? (walkInName || 'Cliente sin cita');
    const checkoutItems = lines
      .filter((line) => line.removable)
      .map((line) => ({
        serviceId: line.serviceId,
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        kind: line.kind as 'service' | 'manual' | 'discount',
      }));

    if (this.modeState() === 'live') {
      this.chargingState.set(true);
      this.errorState.set(null);
      try {
        const result = await this.repository.checkoutSale({
          requestId: this.requestIdState(),
          appointmentId: appointment?.id ?? null,
          items: checkoutItems,
          customerName: appointment ? null : walkInName || null,
          customerPhone: appointment ? null : walkInPhone || null,
          paymentMethod: method,
        });
        if (appointment) this.markAppointmentPaid(appointment.id);
        this.recordPayment(
          result.paymentId,
          appointment?.id ?? null,
          result.totalCents,
          result.paymentMethod,
          result.paidAt,
        );
        this.receiptState.set({
          receiptNumber: `VENTA-${result.saleId.slice(0, 8).toUpperCase()}`,
          customerName,
          customerPhone: appointment ? null : walkInPhone || null,
          items: receiptLines(lines),
          totalCents: result.totalCents,
          subtotalCents: result.subtotalCents,
          taxCents: result.taxCents,
          taxRateBps: result.taxRateBps,
          paymentMethod: result.paymentMethod,
          paidAt: result.paidAt,
        });
        this.finishDraft();
      } catch (error) {
        this.errorState.set(checkoutErrorMessage(error));
      } finally {
        this.chargingState.set(false);
      }
      return;
    }

    const paidAt = new Date().toISOString();
    const subtotalCents = Math.round((total * 100) / 121);
    if (appointment) this.markAppointmentPaid(appointment.id);
    this.recordPayment(
      `payment-${this.paymentsState().length + 1}`,
      appointment?.id ?? null,
      total,
      method,
      paidAt,
    );
    this.receiptState.set({
      receiptNumber: `BORRADOR-${String(this.paymentsState().length).padStart(4, '0')}`,
      customerName,
      customerPhone: appointment ? null : walkInPhone || null,
      items: receiptLines(lines),
      totalCents: total,
      subtotalCents,
      taxCents: total - subtotalCents,
      taxRateBps: 2100,
      paymentMethod: method,
      paidAt,
    });
    this.finishDraft();
  }

  async chargeSelected(): Promise<void> {
    await this.chargeCurrent();
  }

  dismissReceipt(): void {
    this.receiptState.set(null);
  }

  private prepareAppointment(appointment: PosAppointment): void {
    this.selectedAppointmentIdState.set(appointment.id);
    this.walkInState.set(false);
    this.cartState.set([appointmentLine(appointment)]);
    this.requestIdState.set(createRequestId());
    this.receiptState.set(null);
    this.errorState.set(null);
  }

  private finishDraft(): void {
    this.selectedAppointmentIdState.set(null);
    this.walkInState.set(false);
    this.cartState.set([]);
    this.walkInCustomerNameState.set('');
    this.walkInCustomerPhoneState.set('');
  }

  private recordPayment(
    id: string,
    appointmentId: string | null,
    amountCents: number,
    method: PaymentMethod,
    paidAt: string,
  ): void {
    this.paymentsState.update((payments) => [
      ...payments,
      { id, appointmentId, amountCents, method, paidAt },
    ]);
  }

  private markAppointmentPaid(appointmentId: string): void {
    this.appointmentsState.update((appointments) =>
      appointments.map((item) =>
        item.id === appointmentId ? { ...item, status: 'completed', paymentStatus: 'paid' } : item,
      ),
    );
  }
}

function demoAppointment(
  id: string,
  serviceId: string,
  time: string,
  customerName: string,
  serviceName: string,
  priceCents: number,
): PosAppointment {
  return {
    id,
    serviceId,
    startsAt: `2026-11-21T${time}:00+01:00`,
    customerName,
    serviceName,
    priceCents,
    status: 'confirmed',
    paymentStatus: 'pending',
  };
}

function appointmentLine(appointment: PosAppointment): PosCartLine {
  return {
    key: `appointment-${appointment.id}`,
    serviceId: appointment.serviceId,
    kind: 'appointment',
    description: appointment.serviceName,
    quantity: 1,
    unitPriceCents: appointment.priceCents,
    totalCents: appointment.priceCents,
    removable: false,
  };
}

function receiptLines(lines: PosCartLine[]): ReceiptPreview['items'] {
  return lines.map(({ description, quantity, unitPriceCents, totalCents }) => ({
    description,
    quantity,
    unitPriceCents,
    totalCents,
  }));
}

function createRequestId(): string {
  return globalThis.crypto.randomUUID();
}

function checkoutErrorMessage(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : String(error);
  if (message.includes('checkout_pos_sale') || message.includes('PGRST202')) {
    return 'Falta aplicar la migración 0013_pos_walk_in_and_extra_services.sql en Supabase.';
  }
  if (message.includes('APPOINTMENT_ALREADY_PAID')) return 'La cita ya estaba pagada.';
  if (message.includes('APPOINTMENT_NOT_CHARGEABLE')) return 'Esta cita no se puede cobrar.';
  if (message.includes('SERVICE_UNAVAILABLE')) return 'Uno de los servicios ya no está disponible.';
  if (message.includes('EMPTY_SALE')) return 'Añade al menos un servicio antes de cobrar.';
  if (message.includes('FORBIDDEN')) return 'Tu usuario no tiene permiso para cobrar.';
  return 'No se pudo registrar el cobro. No se ha modificado la venta.';
}
