import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FiscalSettings, SaleHistoryItem } from '../../../core/models/backoffice.model';
import { PosHeader } from '../../../shared/pos-header/pos-header/pos-header';
import { BackofficeStore } from '../../backoffice/backoffice-store';

@Component({
  selector: 'app-sales',
  imports: [PosHeader, CurrencyPipe, DatePipe, ReactiveFormsModule],
  templateUrl: './sales.html',
  styleUrl: './sales.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sales implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly store = inject(BackofficeStore);
  protected readonly fullInvoiceSale = signal<SaleHistoryItem | null>(null);
  protected readonly settingsOpen = signal(false);

  protected readonly settingsForm = this.formBuilder.group({
    legalName: ['', [Validators.required, Validators.maxLength(160)]],
    taxId: ['', [Validators.required, Validators.maxLength(30)]],
    legalAddress: ['', [Validators.required, Validators.maxLength(300)]],
    simplifiedInvoiceSeries: ['S', [Validators.required, Validators.maxLength(20)]],
    fullInvoiceSeries: ['F', [Validators.required, Validators.maxLength(20)]],
  });
  protected readonly customerForm = this.formBuilder.group({
    name: ['', [Validators.required, Validators.maxLength(160)]],
    taxId: ['', [Validators.required, Validators.maxLength(30)]],
    address: ['', [Validators.required, Validators.maxLength(300)]],
  });

  async ngOnInit(): Promise<void> {
    await this.store.load();
    const settings = this.store.settings();
    if (settings) this.settingsForm.patchValue(settings);
  }

  protected async saveSettings(): Promise<void> {
    this.settingsForm.markAllAsTouched();
    const current = this.store.settings();
    if (this.settingsForm.invalid || !current) return;
    const value = this.settingsForm.getRawValue();
    const settings: FiscalSettings = { ...current, ...value };
    if (await this.store.saveSettings(settings)) this.settingsOpen.set(false);
  }

  protected async issueSimplified(sale: SaleHistoryItem): Promise<void> {
    await this.store.issueDocument(sale.id, 'simplified', null);
  }

  protected openFullInvoice(sale: SaleHistoryItem): void {
    this.customerForm.reset({ name: sale.customerName, taxId: '', address: '' });
    this.fullInvoiceSale.set(sale);
  }

  protected async issueFull(): Promise<void> {
    this.customerForm.markAllAsTouched();
    const sale = this.fullInvoiceSale();
    if (!sale || this.customerForm.invalid) return;
    const value = this.customerForm.getRawValue();
    if (await this.store.issueDocument(sale.id, 'full', value)) this.fullInvoiceSale.set(null);
  }

  protected printDocument(): void {
    window.print();
  }

  protected paymentLabel(method: string): string {
    return { cash: 'Efectivo', card: 'Tarjeta', bizum: 'Bizum', other: 'Otro' }[method] ?? method;
  }
}
