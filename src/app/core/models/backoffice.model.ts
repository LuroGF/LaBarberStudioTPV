import { PaymentMethod } from './pos.model';

export type FiscalDocumentKind = 'simplified' | 'full';

export interface FiscalSettings {
  businessName: string;
  legalName: string;
  taxId: string;
  legalAddress: string;
  simplifiedInvoiceSeries: string;
  fullInvoiceSeries: string;
}

export interface FiscalDocument {
  id: string;
  saleId: string;
  documentNumber: string;
  kind: FiscalDocumentKind;
  issuedAt: string;
  operationDate: string;
  issuerName: string;
  issuerTaxId: string;
  issuerAddress: string;
  customerName: string | null;
  customerTaxId: string | null;
  customerAddress: string | null;
  description: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  taxRateBps: number;
  paymentMethod: PaymentMethod | 'other';
  aeatStatus: 'not_configured' | 'pending' | 'submitted' | 'rejected';
}

export interface SaleHistoryItem {
  id: string;
  customerName: string;
  description: string;
  totalCents: number;
  subtotalCents: number;
  taxCents: number;
  taxRateBps: number;
  paymentMethod: PaymentMethod | 'other';
  paidAt: string;
  fiscalDocument: FiscalDocument | null;
}

export interface CashClosing {
  id: string;
  businessDate: string;
  salesCount: number;
  totalCents: number;
  cashExpectedCents: number;
  cashCountedCents: number;
  cashDifferenceCents: number;
  cardCents: number;
  bizumCents: number;
  otherCents: number;
  closedAt: string;
}

export interface BackofficeData {
  sales: SaleHistoryItem[];
  closings: CashClosing[];
  settings: FiscalSettings;
}

export interface FullInvoiceCustomer {
  name: string;
  taxId: string;
  address: string;
}
