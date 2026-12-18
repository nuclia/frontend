import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FeaturesService } from './features.service';
import { isSentryTrackingDefined, isSentryTrackingEnabled, setSentryTracking } from './sentry';

@Injectable({
  providedIn: 'root',
})
export class SentryService {
  private features = inject(FeaturesService);

  isStable = toSignal(this.features.unstable.manageTracking);
  canManageTracking = computed(() => location.hostname.startsWith('platform.') && this.isStable());

  isSentryTrackingEnabled(): boolean {
    return isSentryTrackingEnabled();
  }

  isSentryTrackingDefined(): boolean {
    return isSentryTrackingDefined();
  }

  setSentryTracking(enabled: boolean): void {
    setSentryTracking(enabled);
  }
}
