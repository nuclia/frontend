import { inject } from '@angular/core';
import {
  BackendConfigurationService,
  cutTrailingSlash,
  getPathWithoutBase,
  getSafeRedirectBaseUrl,
  OAuthService,
} from '@flaps/core';

/** Catch-all for `**`: `admin` only hosts account pages, so send unknown routes back to
 *  wherever the user came from instead of a dead-end 404. */
export const fallbackRedirectGuard = () => {
  const oauthService = inject(OAuthService);
  const config = inject(BackendConfigurationService);
  const cameFrom = oauthService.getCameFrom();
  const safeBaseUrl = getSafeRedirectBaseUrl(cameFrom, config.getAPIOrigin());
  if (!safeBaseUrl) {
    return true;
  }
  const redirectUrl = new URL(safeBaseUrl);
  redirectUrl.pathname = `${cutTrailingSlash(redirectUrl.pathname)}${getPathWithoutBase(window.location.href)}`;
  redirectUrl.search = window.location.search;
  window.location.href = redirectUrl.toString();
  return false;
};
