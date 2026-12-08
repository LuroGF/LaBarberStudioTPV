import { inject, Injectable } from '@angular/core';
import {
  CheckoutResult,
  CheckoutSaleInput,
  PaymentMethod,
  PosAppointment,
  PosService,
  TodayPosData,
} from '../../core/models/pos.model';
import { SupabaseClient } from '../../core/supabase/supabase-client';

@Injectable({
  providedIn: 'root',
})
export class AppointmentsRepository {
  private readonly supabase = inject(SupabaseClient);

  readonly configured = this.supabase.configured;

  async loadToday(): Promise<TodayPosData> {
    const client = this.supabase.client;
    const now = new Date();
    const lowerBound = new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString();
    const upperBound = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString();

    const [appointmentsResult, servicesResult] = await Promise.all([
      client
        .from('appointments')
        .select(
          'id, service_id, starts_at, service_name, price_cents, status, is_paid, customers(full_name)',
        )
        .in('status', ['pending', 'confirmed', 'completed'])
        .gte('starts_at', lowerBound)
        .lt('starts_at', upperBound)
        .order('starts_at'),
      client
        .from('services')
        .select('id, name, price_cents, duration_minutes')
        .eq('is_active', true)
        .is('deleted_at', null)
        .order('sort_order'),
    ]);

    if (appointmentsResult.error) throw appointmentsResult.error;
    if (servicesResult.error) throw servicesResult.error;

    const todayKey = madridDateKey(now);
    const appointments = ((appointmentsResult.data ?? []) as unknown[])
      .map(parseAppointment)
      .filter((appointment): appointment is PosAppointment => appointment !== null)
      .filter((appointment) => madridDateKey(new Date(appointment.startsAt)) === todayKey);
    const services = ((servicesResult.data ?? []) as unknown[])
      .map(parseService)
      .filter((service): service is PosService => service !== null);

    return { appointments, services };
  }

  async checkoutSale(input: CheckoutSaleInput): Promise<CheckoutResult> {
    const { data, error } = await this.supabase.client.rpc('checkout_pos_sale_v2', {
      p_request_id: input.requestId,
      p_appointment_id: input.appointmentId,
      p_items: input.items,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_payment_method: input.paymentMethod,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!isRecord(row)) throw new Error('INVALID_CHECKOUT_RESPONSE');

    const result = {
      saleId: row['out_sale_id'],
      paymentId: row['out_payment_id'],
      totalCents: row['out_total_cents'],
      subtotalCents: row['out_subtotal_cents'],
      taxCents: row['out_tax_cents'],
      taxRateBps: row['out_tax_rate_bps'],
      paymentMethod: row['out_payment_method'],
      paidAt: row['out_paid_at'],
    };
    if (
      typeof result.saleId !== 'string' ||
      typeof result.paymentId !== 'string' ||
      typeof result.totalCents !== 'number' ||
      typeof result.subtotalCents !== 'number' ||
      typeof result.taxCents !== 'number' ||
      typeof result.taxRateBps !== 'number' ||
      !isPaymentMethod(result.paymentMethod) ||
      typeof result.paidAt !== 'string'
    ) {
      throw new Error('INVALID_CHECKOUT_RESPONSE');
    }
    return result as CheckoutResult;
  }
}

function parseAppointment(value: unknown): PosAppointment | null {
  if (!isRecord(value)) return null;
  const customer = Array.isArray(value['customers']) ? value['customers'][0] : value['customers'];
  if (
    typeof value['id'] !== 'string' ||
    typeof value['starts_at'] !== 'string' ||
    typeof value['service_name'] !== 'string' ||
    typeof value['price_cents'] !== 'number'
  ) {
    return null;
  }

  const status = value['status'] === 'completed' ? 'completed' : 'confirmed';
  return {
    id: value['id'],
    serviceId: typeof value['service_id'] === 'string' ? value['service_id'] : null,
    startsAt: value['starts_at'],
    customerName:
      isRecord(customer) && typeof customer['full_name'] === 'string'
        ? customer['full_name']
        : 'Cliente',
    serviceName: value['service_name'],
    priceCents: value['price_cents'],
    status,
    paymentStatus: value['is_paid'] === true ? 'paid' : 'pending',
  };
}

function parseService(value: unknown): PosService | null {
  if (
    !isRecord(value) ||
    typeof value['id'] !== 'string' ||
    typeof value['name'] !== 'string' ||
    typeof value['price_cents'] !== 'number' ||
    typeof value['duration_minutes'] !== 'number'
  ) {
    return null;
  }
  return {
    id: value['id'],
    name: value['name'],
    priceCents: value['price_cents'],
    durationMinutes: value['duration_minutes'],
  };
}

function madridDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Madrid',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPaymentMethod(value: unknown): value is PaymentMethod {
  return value === 'cash' || value === 'card' || value === 'bizum';
}
