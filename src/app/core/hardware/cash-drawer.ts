import { Injectable } from '@angular/core';
import { posHardwareConfig } from './pos-hardware.config';

export type CashDrawerResult = 'opened' | 'not-configured' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class CashDrawer {
  async open(): Promise<CashDrawerResult> {
    const config = posHardwareConfig.cashDrawer;
    if (!config.enabled) return 'not-configured';

    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'la-barber-tpv' }),
        signal: controller.signal,
      });
      return response.ok ? 'opened' : 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      globalThis.clearTimeout(timeout);
    }
  }
}
