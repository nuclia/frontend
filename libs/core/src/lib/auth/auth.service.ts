import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

const NEXT_URL_KEY = 'NEXT_URL_KEY';
const NEXT_URL_PARAMS_KEY = 'NEXT_URL_PARAMS';
const SIGNUP_DATA = 'SIGNUP_DATA';
const SIGNUP_EMAIL = 'SIGNUP_EMAIL';

/**
 * localStorage keys holding confidential data that must not outlive the session.
 * The OAuth tokens and PKCE values are removed by `@nuclia/core` itself in `auth.logout()`.
 */
const LOGOUT_KEYS = [
  SIGNUP_DATA,
  SIGNUP_EMAIL,
  // libs/sync/src/lib/logic/connectors/confluence.ts (deprecated connector)
  'CONFLUENCE_TOKEN',
  // libs/search-widget/src/core/utils.ts (widget request cache)
  'agentic-rag-widget-cache',
];
/** libs/search-widget/src/core/stores/effects.ts (`persistChatHistory` widget option), optionally suffixed by `.<id>` */
const LOGOUT_KEY_PREFIXES = ['nuclia.chat.history'];

/** Removes confidential application data from localStorage. Registered as the SDK `onLogout` option. */
export function clearBrowserSessionData(storage: Storage = localStorage): void {
  LOGOUT_KEYS.forEach((key) => storage.removeItem(key));
  const prefixed: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && LOGOUT_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      prefixed.push(key);
    }
  }
  prefixed.forEach((key) => storage.removeItem(key));
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  isBrowser = true;

  timerRefreshTokenSubscription: any;

  constructor(@Inject(PLATFORM_ID) platformId: any) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  getNextUrl(): string | null {
    if (this.isBrowser) {
      return localStorage.getItem(NEXT_URL_KEY);
    } else {
      return null;
    }
  }

  setNextUrl(url: string | null): void {
    if (this.isBrowser) {
      if (url) {
        localStorage.setItem(NEXT_URL_KEY, url);
      } else {
        localStorage.removeItem(NEXT_URL_KEY);
      }
    }
  }

  getNextParams(): string | null {
    return localStorage.getItem(NEXT_URL_PARAMS_KEY);
  }

  setNextParams(data: any) {
    if (data) {
      localStorage.setItem(NEXT_URL_PARAMS_KEY, JSON.stringify(data));
    } else {
      localStorage.removeItem(NEXT_URL_PARAMS_KEY);
    }
  }

  getSignUpEmail(): string | null {
    return localStorage.getItem(SIGNUP_EMAIL);
  }

  setSignUpEmail(email: string) {
    localStorage.setItem(SIGNUP_EMAIL, email);
  }

  removeSignUpEmail() {
    localStorage.removeItem(SIGNUP_EMAIL);
  }

  getSignUpToken(): string | null {
    return localStorage.getItem(SIGNUP_DATA);
  }

  setSignUpToken(token: string) {
    localStorage.setItem(SIGNUP_DATA, token);
  }

  removeSignUpToken() {
    localStorage.removeItem(SIGNUP_DATA);
  }
}
