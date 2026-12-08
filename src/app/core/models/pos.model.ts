export type AppointmentStatus = 'confirmed' | 'completed';
export type PaymentMethod = 'cash' | 'card' | 'bizum';
export type RecordedPaymentMethod = PaymentMethod | 'unknown';
export type PaymentStatus = 'pending' | 'paid';

export interface PosAppointment {
  id: string;
  serviceId: string | null;
  startsAt: string;
  customerName: string;
  serviceName: string;
  priceCents: number;
  status: AppointmentStatus;
  paymentStatus: PaymentStatus;
}

export interface PosPayment {
  id: string;
  appointmentId: string | null;
  amountCents: number;
  method: RecordedPaymentMethod;
  paidAt: string;
}

export interface PosService {
  id: string;
  name: string;
  priceCents: number;
  durationMinutes: number;
}

export interface TodayPosData {
  appointments: PosAppointment[];
  services: PosService[];
}

export interface ReceiptPreview {
  receiptNumber: string;
  customerName: string;
  customerPhone: string | null;
  items: ReceiptLine[];
  totalCents: number;
  subtotalCents: number;
  taxCents: number;
  taxRateBps: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
}

export interface ReceiptLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface PosCartLine extends ReceiptLine {
  key: string;
  serviceId: string | null;
  kind: 'appointment' | 'service' | 'manual' | 'discount';
  removable: boolean;
}

export interface CheckoutItemInput {
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  kind: 'service' | 'manual' | 'discount';
}

export interface CheckoutSaleInput {
  requestId: string;
  appointmentId: string | null;
  items: CheckoutItemInput[];
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: PaymentMethod;
}

export interface CheckoutResult {
  saleId: string;
  paymentId: string;
  totalCents: number;
  subtotalCents: number;
  taxCents: number;
  taxRateBps: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
}
