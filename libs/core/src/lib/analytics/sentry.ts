import * as Sentry from '@sentry/angular';
import { browserTracingIntegration } from '@sentry/angular';

export const SENTRY_TRACKING_KEY = 'PDP_SENTRY_TRACKING';

export function isSentryTrackingEnabled(): boolean {
  return localStorage.getItem(SENTRY_TRACKING_KEY) === 'true';
}

export function isSentryTrackingDefined(): boolean {
  return localStorage.getItem(SENTRY_TRACKING_KEY) !== null;
}

export function setSentryTracking(enabled: boolean): void {
  localStorage.setItem(SENTRY_TRACKING_KEY, enabled ? 'true' : 'false');
  if (!enabled) {
    Sentry.close();
  }
}

export function initSentry(
  config: { production?: boolean; version: string; backend: { sentry_url?: string; sentry_environment?: string } },
  client: string,
): void {
  if (!config.production || (client === 'admin' && !isSentryTrackingEnabled())) {
    return;
  }

  Sentry.init({
    dsn: config.backend.sentry_url,
    integrations: [browserTracingIntegration()],
    tracesSampleRate: 5,
  });
  Sentry.withScope((scope) => {
    scope.addEventProcessor((event) => {
      event.environment = config.backend.sentry_environment;
      event.release = config.version;
      return event;
    });
  });

  if (client === 'admin') {
    window.addEventListener('storage', (event) => {
      if ((event.key === SENTRY_TRACKING_KEY || event.key === null) && !isSentryTrackingEnabled()) {
        Sentry.close();
      }
    });
  }
}
