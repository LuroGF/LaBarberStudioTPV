import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AppointmentsRepository } from './appointments-repository';
import { CashRegisterStore } from './cash-register-store';

describe('CashRegisterStore', () => {
  let store: CashRegisterStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(CashRegisterStore);
  });

  it('charges the selected appointment once', async () => {
    expect(store.pendingCount()).toBe(3);
    expect(store.collectedTotal()).toBe(1200);

    store.setPaymentMethod('cash');
    await store.chargeSelected();

    expect(store.pendingCount()).toBe(2);
    expect(store.collectedTotal()).toBe(3600);
    expect(store.collectedByMethod().cash).toBe(2400);
    expect(store.receipt()?.receiptNumber).toBe('BORRADOR-0002');
    expect(store.receipt()?.subtotalCents).toBe(1983);
    expect(store.receipt()?.taxCents).toBe(417);

    await store.chargeSelected();
    expect(store.collectedTotal()).toBe(3600);
  });

  it('does not select an appointment that is already paid', () => {
    store.selectAppointment('appointment-3');
    expect(store.selectedAppointment()?.id).toBe('appointment-2');
  });
});

describe('CashRegisterStore with live data', () => {
  it('registers a real checkout through the repository', async () => {
    const repository = {
      configured: true,
      loadToday: vi.fn().mockResolvedValue({
        appointments: [
          {
            id: 'live-appointment',
            serviceId: 'live-service',
            startsAt: '2026-11-22T10:00:00+01:00',
            customerName: 'Cliente real',
            serviceName: 'Corte',
            priceCents: 2000,
            status: 'confirmed',
            paymentStatus: 'pending',
          },
        ],
        services: [],
      }),
      checkoutSale: vi.fn().mockResolvedValue({
        saleId: '12345678-aaaa-bbbb-cccc-123456789012',
        paymentId: 'payment-live',
        totalCents: 2000,
        subtotalCents: 1653,
        taxCents: 347,
        taxRateBps: 2100,
        paymentMethod: 'card',
        paidAt: '2026-11-22T10:30:00+01:00',
      }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: AppointmentsRepository, useValue: repository }],
    });
    const store = TestBed.inject(CashRegisterStore);
    await store.loadToday();
    store.setPaymentMethod('card');

    await store.chargeSelected();

    expect(repository.checkoutSale).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 'live-appointment',
        items: [],
        customerName: null,
        customerPhone: null,
        paymentMethod: 'card',
      }),
    );
    expect(store.pendingCount()).toBe(0);
    expect(store.receipt()?.receiptNumber).toBe('VENTA-12345678');
    expect(store.receipt()?.subtotalCents).toBe(1653);
    expect(store.receipt()?.taxCents).toBe(347);
    expect(store.collectedByMethod().card).toBe(2000);
  });

  it('registers a walk-in sale with more than one service', async () => {
    const repository = {
      configured: true,
      loadToday: vi.fn().mockResolvedValue({
        appointments: [],
        services: [
          { id: 'cut', name: 'Corte', priceCents: 1000, durationMinutes: 30 },
          { id: 'beard', name: 'Barba', priceCents: 700, durationMinutes: 20 },
        ],
      }),
      checkoutSale: vi.fn().mockResolvedValue({
        saleId: '87654321-aaaa-bbbb-cccc-123456789012',
        paymentId: 'payment-walk-in',
        totalCents: 2700,
        subtotalCents: 2231,
        taxCents: 469,
        taxRateBps: 2100,
        paymentMethod: 'cash',
        paidAt: '2026-11-22T11:00:00+01:00',
      }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: AppointmentsRepository, useValue: repository }],
    });
    const store = TestBed.inject(CashRegisterStore);
    await store.loadToday();
    store.beginWalkIn();
    store.addService('cut');
    store.addService('cut');
    store.addService('beard');
    store.setWalkInCustomer('Pablo', '600 123 123');
    store.addManualItem('Repaso de cuello', 300);
    store.applyDiscount('Promoción', 300);
    store.setPaymentMethod('cash');

    await store.chargeSelected();

    expect(repository.checkoutSale).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: null,
        customerName: 'Pablo',
        customerPhone: '600 123 123',
        items: [
          {
            serviceId: 'cut',
            description: 'Corte',
            quantity: 2,
            unitPriceCents: 1000,
            kind: 'service',
          },
          {
            serviceId: 'beard',
            description: 'Barba',
            quantity: 1,
            unitPriceCents: 700,
            kind: 'service',
          },
          expect.objectContaining({ kind: 'manual', unitPriceCents: 300 }),
          expect.objectContaining({ kind: 'discount', unitPriceCents: -300 }),
        ],
        paymentMethod: 'cash',
      }),
    );
    expect(store.receipt()?.items).toHaveLength(4);
    expect(store.receipt()?.customerName).toBe('Pablo');
    expect(store.receipt()?.customerPhone).toBe('600 123 123');
    expect(store.receipt()?.totalCents).toBe(2700);
    expect(store.collectedByMethod().cash).toBe(2700);
  });
});
