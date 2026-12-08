import { inject, Injectable } from '@angular/core';
import {
  BackofficeData,
  CashClosing,
  FiscalDocument,
  FiscalDocumentKind,
  FiscalSettings,
  FullInvoiceCustomer,
  SaleHistoryItem,
} from '../../core/models/backoffice.model';
import { SupabaseClient } from '../../core/supabase/supabase-client';

@Injectable({ providedIn: 'root' })
export class BackofficeRepository {
  private readonly supabase = inject(SupabaseClient);

  async load(): Promise<BackofficeData> {
    const client = this.supabase.client;
    const [salesResult, closingsResult, settingsResult] = await Promise.all([
      client
        .from('sales')
        .select(
          'id, customer_name_snapshot, subtotal_cents, tax_cents, total_cents, tax_rate_bps, paid_at, customers(full_name), sale_items(description), payments(method), fiscal_documents(*)',
        )
        .eq('status', 'paid')
        .order('paid_at', { ascending: false })
        .limit(200),
      client.from('cash_closings').select('*').order('business_date', { ascending: false }).limit(90),
      client
        .from('business_settings')
        .select(
          'business_name, legal_name, tax_id, legal_address, simplified_invoice_series, full_invoice_series',
        )
        .eq('id', true)
        .single(),
    ]);
    if (salesResult.error) throw salesResult.error;
    if (closingsResult.error) throw closingsResult.error;
    if (settingsResult.error) throw settingsResult.error;

    return {
      sales: ((salesResult.data ?? []) as unknown[])
        .map(parseSale)
        .filter((sale): sale is SaleHistoryItem => sale !== null),
      closings: ((closingsResult.data ?? []) as unknown[])
        .map((closing) => parseClosing(closing))
        .filter((closing): closing is CashClosing => closing !== null),
      settings: parseSettings(settingsResult.data),
    };
  }

  async saveSettings(settings: FiscalSettings): Promise<void> {
    const { error } = await this.supabase.client
      .from('business_settings')
      .update({
        legal_name: settings.legalName,
        tax_id: settings.taxId,
        legal_address: settings.legalAddress,
        simplified_invoice_series: settings.simplifiedInvoiceSeries,
        full_invoice_series: settings.fullInvoiceSeries,
      })
      .eq('id', true);
    if (error) throw error;
  }

  async issueFiscalDocument(
    saleId: string,
    kind: FiscalDocumentKind,
    customer: FullInvoiceCustomer | null,
  ): Promise<FiscalDocument> {
    const { data, error } = await this.supabase.client.rpc('issue_fiscal_document', {
      p_sale_id: saleId,
      p_kind: kind,
      p_customer_name: customer?.name ?? null,
      p_customer_tax_id: customer?.taxId ?? null,
      p_customer_address: customer?.address ?? null,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return parseRpcDocument(row, saleId);
  }

  async closeCashDay(businessDate: string, cashCountedCents: number): Promise<CashClosing> {
    const { data, error } = await this.supabase.client.rpc('close_cash_day', {
      p_business_date: businessDate,
      p_cash_counted_cents: cashCountedCents,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    const closing = parseClosing(row, 'out_');
    if (!closing) throw new Error('INVALID_CLOSING_RESPONSE');
    return closing;
  }
}

function parseSale(value: unknown): SaleHistoryItem | null {
  if (!isRecord(value)) return null;
  const customer = relation(value['customers']);
  const itemDescriptions = relations(value['sale_items'])
    .map((item) => stringValue(item['description']))
    .filter((description): description is string => description !== null);
  const payment = relation(value['payments']);
  const documentRow = relation(value['fiscal_documents']);
  if (
    typeof value['id'] !== 'string' ||
    typeof value['total_cents'] !== 'number' ||
    typeof value['subtotal_cents'] !== 'number' ||
    typeof value['tax_cents'] !== 'number' ||
    typeof value['tax_rate_bps'] !== 'number' ||
    typeof value['paid_at'] !== 'string'
  ) {
    return null;
  }
  return {
    id: value['id'],
    customerName:
      stringValue(customer?.['full_name']) ??
      stringValue(value['customer_name_snapshot']) ??
      'Cliente',
    description: itemDescriptions.join(', ') || 'Servicio de peluquería',
    totalCents: value['total_cents'],
    subtotalCents: value['subtotal_cents'],
    taxCents: value['tax_cents'],
    taxRateBps: value['tax_rate_bps'],
    paymentMethod: paymentMethod(payment?.['method']),
    paidAt: value['paid_at'],
    fiscalDocument: documentRow ? parseDocument(documentRow, value['id']) : null,
  };
}

function parseDocument(value: Record<string, unknown>, saleId: string): FiscalDocument | null {
  const result: FiscalDocument = {
    id: stringValue(value['id']) ?? '',
    saleId,
    documentNumber: stringValue(value['document_number']) ?? '',
    kind: value['kind'] === 'full' ? 'full' : 'simplified',
    issuedAt: stringValue(value['issued_at']) ?? '',
    operationDate: stringValue(value['operation_date']) ?? '',
    issuerName: stringValue(value['issuer_name']) ?? '',
    issuerTaxId: stringValue(value['issuer_tax_id']) ?? '',
    issuerAddress: stringValue(value['issuer_address']) ?? '',
    customerName: stringValue(value['customer_name']),
    customerTaxId: stringValue(value['customer_tax_id']),
    customerAddress: stringValue(value['customer_address']),
    description: stringValue(value['description']) ?? '',
    subtotalCents: numberValue(value['subtotal_cents']),
    taxCents: numberValue(value['tax_cents']),
    totalCents: numberValue(value['total_cents']),
    taxRateBps: numberValue(value['tax_rate_bps']),
    paymentMethod: paymentMethod(value['payment_method']),
    aeatStatus: aeatStatus(value['aeat_status']),
  };
  return result.id && result.documentNumber ? result : null;
}

function parseRpcDocument(value: unknown, saleId: string): FiscalDocument {
  if (!isRecord(value)) throw new Error('INVALID_FISCAL_RESPONSE');
  const mapped: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) mapped[key.replace(/^out_/, '')] = item;
  mapped['id'] = value['out_document_id'];
  const document = parseDocument(mapped, saleId);
  if (!document) throw new Error('INVALID_FISCAL_RESPONSE');
  return document;
}

function parseClosing(value: unknown, prefix = ''): CashClosing | null {
  if (!isRecord(value)) return null;
  const get = (name: string) => value[`${prefix}${name}`];
  const result: CashClosing = {
    id: stringValue(get('closing_id')) ?? stringValue(get('id')) ?? '',
    businessDate: stringValue(get('business_date')) ?? '',
    salesCount: numberValue(get('sales_count')),
    totalCents: numberValue(get('total_cents')),
    cashExpectedCents: numberValue(get('cash_expected_cents')),
    cashCountedCents: numberValue(get('cash_counted_cents')),
    cashDifferenceCents: numberValue(get('cash_difference_cents')),
    cardCents: numberValue(get('card_cents')),
    bizumCents: numberValue(get('bizum_cents')),
    otherCents: numberValue(get('other_cents')),
    closedAt: stringValue(get('closed_at')) ?? '',
  };
  return result.id && result.businessDate ? result : null;
}

function parseSettings(value: unknown): FiscalSettings {
  if (!isRecord(value)) throw new Error('INVALID_SETTINGS_RESPONSE');
  return {
    businessName: stringValue(value['business_name']) ?? 'LA BARBER STUDIO',
    legalName: stringValue(value['legal_name']) ?? '',
    taxId: stringValue(value['tax_id']) ?? '',
    legalAddress: stringValue(value['legal_address']) ?? '',
    simplifiedInvoiceSeries: stringValue(value['simplified_invoice_series']) ?? 'S',
    fullInvoiceSeries: stringValue(value['full_invoice_series']) ?? 'F',
  };
}

function relation(value: unknown): Record<string, unknown> | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return isRecord(candidate) ? candidate : null;
}

function relations(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return isRecord(value) ? [value] : [];
  return value.filter((item): item is Record<string, unknown> => isRecord(item));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function paymentMethod(value: unknown): 'cash' | 'card' | 'bizum' | 'other' {
  return value === 'cash' || value === 'card' || value === 'bizum' ? value : 'other';
}

function aeatStatus(value: unknown): FiscalDocument['aeatStatus'] {
  return value === 'pending' || value === 'submitted' || value === 'rejected'
    ? value
    : 'not_configured';
}
