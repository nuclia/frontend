import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BrandService } from '../services';

export const SENTRY_TRACKING_KEY = 'PDP_SENTRY_TRACKING';

@Injectable({
  providedIn: 'root',
})
export class SentryService {
  private brandService = inject(BrandService);

  isPDP = toSignal(this.brandService.isPDP);
  canManageTracking = computed(() => this.isPDP() && location.hostname.startsWith('platform.'));

  isSentryTrackingEnabled(): boolean {
    return localStorage.getItem(SENTRY_TRACKING_KEY) === 'true';
  }

  isSentryTrackingDefined(): boolean {
    return localStorage.getItem(SENTRY_TRACKING_KEY) !== null;
  }

  setSentryTracking(enabled: boolean): void {
    localStorage.setItem(SENTRY_TRACKING_KEY, enabled ? 'true' : 'false');
  }
}
