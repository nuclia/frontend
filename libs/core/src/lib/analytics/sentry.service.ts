import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BrandService } from '../services';
import { FeaturesService } from './features.service';
import { isSentryTrackingDefined, isSentryTrackingEnabled, setSentryTracking } from './sentry';

@Injectable({
  providedIn: 'root',
})
export class SentryService {
  private brandService = inject(BrandService);
  private features = inject(FeaturesService);

  isStable = toSignal(this.features.unstable.manageTracking);
  isPDP = toSignal(this.brandService.isPDP);
  canManageTracking = computed(() => this.isPDP() && location.hostname.startsWith('platform.') && this.isStable());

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
