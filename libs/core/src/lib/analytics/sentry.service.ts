import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FeaturesService } from './features.service';

export const SENTRY_TRACKING_KEY = 'PDP_SENTRY_TRACKING';

@Injectable({
  providedIn: 'root',
})
export class SentryService {
  private features = inject(FeaturesService);

  isStable = toSignal(this.features.unstable.manageTracking);
  canManageTracking = computed(() => location.hostname.startsWith('platform.') && this.isStable());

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
