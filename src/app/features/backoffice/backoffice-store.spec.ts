import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BackofficeRepository } from './backoffice-repository';
import { BackofficeStore } from './backoffice-store';

describe('BackofficeStore', () => {
  const settings = {
    businessName: 'LA BARBER STUDIO',
    legalName: 'Titular de prueba',
    taxId: '00000000T',
    legalAddress: 'Dirección de prueba',
    simplifiedInvoiceSeries: 'S',
    fullInvoiceSeries: 'F',
  };
  const sale = {
    id: 'sale-1',
    customerName: 'Cliente',
    description: 'Corte',
    totalCents: 2420,
    subtotalCents: 2000,
    taxCents: 420,
    taxRateBps: 2100,
    paymentMethod: 'cash' as const,
    paidAt: '2026-12-03T10:00:00+01:00',
    fiscalDocument: null,
  };
  const document = {
    id: 'document-1',
    saleId: sale.id,
    documentNumber: 'S-2026-000001',
    kind: 'simplified' as const,
    issuedAt: '2026-12-03T10:01:00+01:00',
    operationDate: '2026-12-03',
    issuerName: settings.legalName,
    issuerTaxId: settings.taxId,
    issuerAddress: settings.legalAddress,
    customerName: 'Cliente',
    customerTaxId: null,
    customerAddress: null,
    description: 'Corte',
    subtotalCents: 2000,
    taxCents: 420,
    totalCents: 2420,
    taxRateBps: 2100,
    paymentMethod: 'cash' as const,
    aeatStatus: 'not_configured' as const,
  };

  it('loads sales and detects complete fiscal settings', async () => {
    const repository = repositoryMock();
    const store = configure(repository);
    await store.load();
    expect(store.sales()).toEqual([sale]);
    expect(store.fiscalReady()).toBe(true);
  });

  it('adds an issued document to its sale', async () => {
    const repository = repositoryMock();
    const store = configure(repository);
    await store.load();
    await store.issueDocument(sale.id, 'simplified', null);
    expect(repository.issueFiscalDocument).toHaveBeenCalledWith(sale.id, 'simplified', null);
    expect(store.sales()[0].fiscalDocument?.documentNumber).toBe('S-2026-000001');
    expect(store.selectedDocument()).toEqual(document);
  });

  it('stores the returned cash closing', async () => {
    const repository = repositoryMock();
    const store = configure(repository);
    await store.load();
    await store.closeDay('2026-12-03', 2500);
    expect(store.closings()[0].cashCountedCents).toBe(2500);
  });

  function repositoryMock() {
    return {
      load: vi.fn().mockResolvedValue({ sales: [sale], closings: [], settings }),
      saveSettings: vi.fn().mockResolvedValue(undefined),
      issueFiscalDocument: vi.fn().mockResolvedValue(document),
      closeCashDay: vi.fn().mockResolvedValue({
        id: 'closing-1',
        businessDate: '2026-12-03',
        salesCount: 1,
        totalCents: 2420,
        cashExpectedCents: 2420,
        cashCountedCents: 2500,
        cashDifferenceCents: 80,
        cardCents: 0,
        bizumCents: 0,
        otherCents: 0,
        closedAt: '2026-12-03T20:00:00+01:00',
      }),
    };
  }

  function configure(repository: ReturnType<typeof repositoryMock>): BackofficeStore {
    TestBed.configureTestingModule({
      providers: [{ provide: BackofficeRepository, useValue: repository }],
    });
    return TestBed.inject(BackofficeStore);
  }
});
