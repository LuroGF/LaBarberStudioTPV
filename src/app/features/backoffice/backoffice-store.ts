import { computed, inject, Injectable, signal } from '@angular/core';
import {
  CashClosing,
  FiscalDocument,
  FiscalDocumentKind,
  FiscalSettings,
  FullInvoiceCustomer,
  SaleHistoryItem,
} from '../../core/models/backoffice.model';
import { BackofficeRepository } from './backoffice-repository';

@Injectable({ providedIn: 'root' })
export class BackofficeStore {
  private readonly repository = inject(BackofficeRepository);
  private readonly salesState = signal<SaleHistoryItem[]>([]);
  private readonly closingsState = signal<CashClosing[]>([]);
  private readonly settingsState = signal<FiscalSettings | null>(null);
  private readonly selectedDocumentState = signal<FiscalDocument | null>(null);
  private readonly loadingState = signal(false);
  private readonly workingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly loadedState = signal(false);

  readonly sales = this.salesState.asReadonly();
  readonly closings = this.closingsState.asReadonly();
  readonly settings = this.settingsState.asReadonly();
  readonly selectedDocument = this.selectedDocumentState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly working = this.workingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly fiscalReady = computed(() => {
    const settings = this.settingsState();
    return Boolean(settings?.legalName.trim() && settings?.taxId.trim() && settings?.legalAddress.trim());
  });

  async load(force = false): Promise<void> {
    if (this.loadedState() && !force) return;
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      const data = await this.repository.load();
      this.salesState.set(data.sales);
      this.closingsState.set(data.closings);
      this.settingsState.set(data.settings);
      this.loadedState.set(true);
    } catch {
      this.errorState.set('No se pudieron cargar las ventas y cierres.');
    } finally {
      this.loadingState.set(false);
    }
  }

  async saveSettings(settings: FiscalSettings): Promise<boolean> {
    return this.run(async () => {
      await this.repository.saveSettings(settings);
      this.settingsState.set(settings);
    });
  }

  async issueDocument(
    saleId: string,
    kind: FiscalDocumentKind,
    customer: FullInvoiceCustomer | null,
  ): Promise<boolean> {
    return this.run(async () => {
      const document = await this.repository.issueFiscalDocument(saleId, kind, customer);
      this.salesState.update((sales) =>
        sales.map((sale) => (sale.id === saleId ? { ...sale, fiscalDocument: document } : sale)),
      );
      this.selectedDocumentState.set(document);
    });
  }

  showDocument(document: FiscalDocument): void {
    this.selectedDocumentState.set(document);
  }

  dismissDocument(): void {
    this.selectedDocumentState.set(null);
  }

  async closeDay(businessDate: string, cashCountedCents: number): Promise<boolean> {
    return this.run(async () => {
      const closing = await this.repository.closeCashDay(businessDate, cashCountedCents);
      this.closingsState.update((closings) => [
        closing,
        ...closings.filter((item) => item.id !== closing.id),
      ]);
    });
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    this.workingState.set(true);
    this.errorState.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.errorState.set(backofficeErrorMessage(error));
      return false;
    } finally {
      this.workingState.set(false);
    }
  }
}

function backofficeErrorMessage(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : String(error);
  if (message.includes('FISCAL_SETTINGS_INCOMPLETE')) return 'Completa primero los datos fiscales del negocio.';
  if (message.includes('CUSTOMER_FISCAL_DATA_REQUIRED')) return 'Faltan los datos fiscales del cliente.';
  if (message.includes('SIMPLIFIED_INVOICE_LIMIT')) return 'El importe supera el límite de factura simplificada.';
  if (message.includes('issue_fiscal_document') || message.includes('close_cash_day')) {
    return 'Falta aplicar la migración 0012_pos_backoffice_fiscal.sql en Supabase.';
  }
  return 'No se pudo completar la operación. No se han guardado cambios parciales.';
}
