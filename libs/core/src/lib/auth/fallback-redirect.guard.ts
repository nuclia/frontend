import { DOCUMENT, inject } from '@angular/core';
import { BackendConfigurationService } from '../config';
import { cutTrailingSlash, getPathWithoutBase } from '../utils/base-path';
import { getSafeRedirectBaseUrl } from '../utils/safe-redirect';
import { OAuthService } from './oauth.service';

/**
 * Catch-all guard for the `**` wildcard route of the apps that only host a few routes (`auth`, `admin`).
 * Instead of a dead-end 404, it sends the user back to the app they came from, keeping the path and query,
 * since an unknown route most likely belongs to that app (`/user/onboarding`, `/user/login-redirect`,
 * `/at/:account/...`, stale bookmarks...).
 *
 * The current app's base path is dropped from the path, and the originating app's own base path
 * (e.g. `platform.<env>/rag`) is kept.
 *
 * Security: `cameFrom` comes from localStorage, so it's validated against the backend domain.
 * If validation fails the guard returns true and the 404 page renders; no redirect target is guessed.
 */
export const fallbackRedirectGuard = () => {
  const oauthService = inject(OAuthService);
  const config = inject(BackendConfigurationService);
  const { location, baseURI } = inject(DOCUMENT);
  const safeBaseUrl = getSafeRedirectBaseUrl(oauthService.getCameFrom(), config.getAPIOrigin());
  if (!safeBaseUrl) {
    return true;
  }
  const redirectUrl = new URL(safeBaseUrl);
  redirectUrl.pathname = `${cutTrailingSlash(redirectUrl.pathname)}${getPathWithoutBase(location.href, baseURI)}`;
  redirectUrl.search = location.search;
  location.href = redirectUrl.toString();
  return false;
};
