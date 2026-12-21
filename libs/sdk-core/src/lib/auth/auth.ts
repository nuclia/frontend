import { from, Observable, of, ReplaySubject, Subscription, tap, throwError, timer } from 'rxjs';
import { fromFetch } from 'rxjs/fetch';
import { catchError, filter, map, skip, switchMap } from 'rxjs/operators';
import type { IAuthentication, INuclia } from '../models';
import { JwtHelper, JwtUser } from './jwt-helpers';

import { replaceSubdomainInUrl, setZoneInRegionalUrl } from '../rest/utils';
import { type AuthInfo, type AuthTokens, type MagicAction, type NucliaDBRole } from './auth.models';

const LOCALSTORAGE_AUTH_KEY = 'JWT_KEY';
const LOCALSTORAGE_REFRESH_KEY = 'JWT_REFRESH_KEY';
const LOCALSTORAGE_ID_TOKEN_KEY = 'JWT_ID_TOKEN_KEY';
const OAUTH_FLOW_KEYS = ['oauth_state', 'oauth_nonce', 'code_verifier'];
const REFRESH_DELAY = 6 * 60 * 60 * 1000; // 6 hours — cap for long-lived tokens (e.g. legacy 120h)
const REFRESH_BUFFER = 60_000; // refresh 1 minute before expiry

/**
 * It manages authentication to the Nuclia backend.
 * It can be based on login/password for account authentication,
 * or on an API key for private Knowledge Box authentication.
 * Authentication is not necessary when using a public Knowledge Box.
 */
export class Authentication implements IAuthentication {
  private nuclia: INuclia;
  private _isAuthenticated = new ReplaySubject<boolean>(1);
  private timerSubscription?: Subscription;

  public constructor(nuclia: INuclia) {
    this.nuclia = nuclia;
    if (this.nuclia.options.knowledgeBox) {
      // if knowledgeBox is defined, we are using service account (or the kb is public)
      this._isAuthenticated.next(true);
    } else {
      this.checkTokenExpiration();
    }
  }

  /**
   * Returns the authentication header (which will be `Authorization` for account authentication, or `X-NUCLIA-SERVICEACCOUNT` for private Knowledge Box authentication).
   *
   * Example:
    ```ts
    const headers = nuclia.auth.getAuthHeaders();
    ```
   */
  getAuthHeaders(): { [key: string]: string };
  getAuthHeaders(method: string, path: string): { [key: string]: string };
  getAuthHeaders(method?: string, path?: string): { [key: string]: string } {
    if (this.nuclia.options.apiKey) {
      return { 'X-NUCLIA-SERVICEACCOUNT': `Bearer ${this.nuclia.options.apiKey}` };
    } else if (this.getToken()) {
      return { Authorization: `Bearer ${this.getToken()}` };
    } else {
      return {};
    }
  }

  private getNucliaDbRole(method?: string, path?: string): NucliaDBRole {
    let nucliaDbRole: NucliaDBRole;
    switch (method) {
      case 'PUT':
      case 'PATCH':
      case 'POST':
      case 'DELETE':
        nucliaDbRole = 'WRITER';
        break;
      default:
        nucliaDbRole = 'READER';
    }
    if (
      path === '/kbs' ||
      ((method === 'PATCH' || method === 'DELETE') && path?.startsWith('/kb') && path?.split('/').length === 3)
    ) {
      nucliaDbRole = 'MANAGER';
    } else if (
      path?.endsWith('/search') ||
      path?.endsWith('/find') ||
      path?.endsWith('/catalog') ||
      path?.endsWith('/ask')
    ) {
      nucliaDbRole = 'READER';
    }
    return nucliaDbRole;
  }

  /**
   * Emits when the authentication status changes.
   *
   * Example:
    ```ts
    nuclia.auth.isAuthenticated().subscribe((isAuthenticated) => {
      if (isAuthenticated) {
        console.log('You are authenticated');
      } else {
        console.log('You are not authenticated');
      }
    });
    ```
   */
  isAuthenticated(): Observable<boolean> {
    return this._isAuthenticated.asObservable();
  }

  /**
   * Returns an `Observable` emitting when the user has logged out.
   *
   * Example:
    ```ts
    nuclia.auth.hasLoggedOut().subscribe((loggedOut) => {
      if (loggedOut) {
        // do something
      }
    });
    ```
   */
  hasLoggedOut(): Observable<boolean> {
    return this.isAuthenticated().pipe(
      skip(1),
      filter((isAuth) => !isAuth),
    );
  }

  getAuthUrl(): string {
    return `${this.nuclia.options.backend}/auth`;
  }

  getHydraUrl(): string {
    return replaceSubdomainInUrl(this.nuclia.options.backend, 'oauth').replace('/api', '');
  }

  redirectToOAuth(queryParams?: { [key: string]: string | boolean }, oauthUrlParams?: { [key: string]: string }) {
    queryParams ??= {};
    const oauthParams = this.nuclia.options.oauth;
    if (!oauthParams) {
      throw new Error('OAuth parameters are missing.');
    }
    if (Object.keys(queryParams).length === 0) {
      queryParams = { random: this.generateSecureToken(32) };
    }
    // Always include came_from in the state for OAuth flow
    if (!queryParams['came_from']) {
      queryParams['came_from'] = this.getAppBaseUri();
    }
    const stateToken = btoa(JSON.stringify(queryParams));
    const nonceToken = this.generateSecureToken(32);

    // Generate PKCE parameters
    const codeVerifier = this.generateCodeVerifier();
    this.generateCodeChallenge(codeVerifier).then((codeChallenge) => {
      localStorage.setItem('oauth_state', stateToken);
      localStorage.setItem('oauth_nonce', nonceToken);
      localStorage.setItem('code_verifier', codeVerifier);

      const authParams = new URLSearchParams({
        response_type: 'code',
        client_id: oauthParams.client_id,
        redirect_uri: this.getCallbackUri(),
        scope: 'offline_access openid',
        state: stateToken,
        nonce: nonceToken,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });

      // Append any extra OAuth authorization-endpoint parameters (e.g. prompt=login, max_age=0
      // for forced re-authentication).  These are distinct from the state-token params above and
      // are sent directly to the Hydra authorization endpoint.
      if (oauthUrlParams) {
        Object.entries(oauthUrlParams).forEach(([key, value]) => authParams.set(key, value));
      }

      const authorizationUrl = `${this.getHydraUrl()}/oauth2/auth?${authParams}`;
      window.location.href = authorizationUrl;
    });
  }

  processAuthorizationResponse(authCode: string, returnedState: string): Observable<{ success: boolean; state: any }> {
    const expectedState = localStorage.getItem('oauth_state');

    if (returnedState !== expectedState) {
      console.error('State validation failed - possible security issue');
      return of({ success: false, state: {} });
    }
    return this.exchangeAuthorizationCode(authCode).pipe(
      map(() => {
        localStorage.removeItem('oauth_state');
        localStorage.removeItem('oauth_nonce');
        let state = {};
        try {
          state = JSON.parse(atob(returnedState));
        } catch {
          console.error('Cannot parse state');
        }
        return { success: true, state };
      }),
    );
  }

  private exchangeAuthorizationCode(authCode: string) {
    if (!this.nuclia.options.oauth) {
      return throwError(() => new Error('Code verifier not found - PKCE flow compromised'));
    }
    const codeVerifier = localStorage.getItem('code_verifier');

    if (!codeVerifier) {
      throw new Error('Code verifier not found - PKCE flow compromised');
    }

    const tokenRequestBody = new URLSearchParams({
      grant_type: 'authorization_code',
      code: authCode,
      redirect_uri: this.getCallbackUri(),
      client_id: this.nuclia.options.oauth.client_id,
      code_verifier: codeVerifier,
    });

    return this.fetch<AuthTokens>(`${this.getHydraUrl()}/oauth2/token`, tokenRequestBody, {}, true).pipe(
      map((tokenData) => {
        this.authenticate(tokenData);
        localStorage.removeItem('code_verifier');
      }),
    );
  }

  private getBasePath(): string {
    const base = typeof document === 'undefined' ? null : document.querySelector<HTMLBaseElement>('base[href]');
    const path = base ? new URL(base.href).pathname : '/';
    return path.endsWith('/') ? path : `${path}/`;
  }

  private getCallbackUri(): string {
    return `${window.location.origin}${this.getBasePath()}user/callback`;
  }

  private getAppBaseUri(): string {
    return this.getAppRootUri().replace(/\/$/, '');
  }

  private getAppRootUri(): string {
    const basePath = this.getBasePath();
    return `${window.location.origin}${basePath === '/' ? '' : basePath}`;
  }

  private generateSecureToken(length: number) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const values = new Uint8Array(length);
    crypto.getRandomValues(values);
    return Array.from(values)
      .map((v) => chars[v % chars.length])
      .join('');
  }

  private generateCodeVerifier() {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return this.base64URLEncode(array);
  }

  private base64URLEncode(buffer: Uint8Array<ArrayBuffer>) {
    return btoa(String.fromCodePoint(...buffer))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  private generateCodeChallenge(verifier: string) {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    return crypto.subtle.digest('SHA-256', data).then((hash) => this.base64URLEncode(new Uint8Array(hash)));
  }

  /**
   * Returns a boolean if successful. Stores authentication tokens in localStorage and triggers `isAuthenticated`.
   *
   * This method is automatically called when using `login` and can be useful when using a custom authentication flow.
   *
   * Example:
      ```ts
      nuclia.auth.authenticate(tokens);
      ```
   */
  authenticate(tokens: AuthTokens): boolean {
    if (tokens.access_token) {
      this.storeTokens(tokens);
      this._isAuthenticated.next(true);
      return true;
    } else {
      this._isAuthenticated.next(false);
      return false;
    }
  }

  /**
   * Removes the tokens and pending OAuth flow values stored in localStorage, runs the `onLogout` option,
   * then calls the logout endpoint.
   */
  logout(): void {
    const id_token = localStorage.getItem(LOCALSTORAGE_ID_TOKEN_KEY) || '';
    localStorage.removeItem(LOCALSTORAGE_AUTH_KEY);
    localStorage.removeItem(LOCALSTORAGE_REFRESH_KEY);
    localStorage.removeItem(LOCALSTORAGE_ID_TOKEN_KEY);
    OAUTH_FLOW_KEYS.forEach((key) => localStorage.removeItem(key));
    try {
      this.nuclia.options.onLogout?.();
    } catch (error) {
      console.error('onLogout failed', error);
    }
    if (!id_token) {
      window.location.assign(this.getAppRootUri());
      return;
    }
    const logoutParams = new URLSearchParams({
      id_token_hint: id_token,
      post_logout_redirect_uri: this.getAppRootUri(),
    });
    window.location.assign(`${this.getHydraUrl()}/oauth2/sessions/logout?${logoutParams}`);
  }

  refresh(): Observable<boolean> {
    if (!this.nuclia.options.oauth) {
      return throwError(() => new Error('OAuth parameters are missing.'));
    }
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.nuclia.options.oauth.client_id,
      refresh_token: this.getRefreshToken(),
    });
    return this.fetch<AuthTokens>(`${this.getHydraUrl()}/oauth2/token`, body, {}, true).pipe(
      catchError((e) => {
        this.logout();
        return throwError(e);
      }),
      map((tokens: AuthTokens) => {
        if (tokens.access_token) {
          this.storeTokens(tokens);
          return true;
        } else {
          this.logout();
          return false;
        }
      }),
    );
  }

  /** Returns authentication token stored in localStorage. */
  getToken(force?: boolean): string {
    if (force) {
      return localStorage.getItem(LOCALSTORAGE_AUTH_KEY) || '';
    }
    let token = '';
    try {
      token = this.nuclia.options.public ? '' : localStorage.getItem(LOCALSTORAGE_AUTH_KEY) || '';
    } catch (e) {
      // Local storage is disabled
      console.error(e);
    }
    return token;
  }

  /**
   * Sets the current user’s password.
   *
   * Example:
    ```ts
    nuclia.auth.setPassword(password).subscribe({
      next: (success) => {
        this.passwordError = success ? '' : 'Error';
        console.log('password set', success);
      },
      error: (error) => {
        this.passwordError = 'Error';
        console.error(error);
      },
      complete: () => {
        this.pending = false;
      },
    });
    ```
   */
  setPassword(password: string): Observable<boolean> {
    return this.fetch<AuthTokens>(`${this.getAuthUrl()}/setpassword`, { password }).pipe(
      map((tokens) => this.authenticate(tokens)),
    );
  }

  /**
   * Deletes current user account and removes stored tokens.
   *
   * Example:
    ```ts
    nuclia.auth.deleteAuthenticatedUser().subscribe(() => {
      console.log('User deleted');
    });
    ```
   */
  deleteAuthenticatedUser(): Observable<void> {
    return this.nuclia.rest.delete('/user').pipe(
      tap(() => {
        // Clear the tokens silently: emitting `isAuthenticated(false)` would trigger the apps' logout redirect
        // and prevent them from displaying the farewell page.
        this.timerSubscription?.unsubscribe();
        localStorage.removeItem(LOCALSTORAGE_AUTH_KEY);
        localStorage.removeItem(LOCALSTORAGE_REFRESH_KEY);
        localStorage.removeItem(LOCALSTORAGE_ID_TOKEN_KEY);
      }),
    );
  }

  /**
   * Requests an email OTP for the currently authenticated user.
   * Used to verify identity when deleting an account via email-based providers.
   *
   * Example:
    ```ts
    nuclia.auth.requestEmailOtp().subscribe(() => {
      console.log('OTP sent');
    });
    ```
   */
  requestEmailOtp(): Observable<void> {
    return this.nuclia.rest.post(`${this.getAuthUrl()}/otp/email`, {});
  }

  /** Returns authentication information */
  getAuthInfo(includeIP = false): Observable<AuthInfo> {
    return this.nuclia.rest.get(`/authorizer/info${includeIP ? '?ip_info=1' : ''}`);
  }

  /**
   * Parses JWT token and returns corresponding user information.
   *
   * Example:
    ```ts
    const user = nuclia.auth.getJWTUser();
    console.log(`Hello ${user?.ext.first_name}!`);
    ```
   */
  getJWTUser(): JwtUser | null {
    const token = this.getToken();
    if (token) {
      const helper = new JwtHelper(token);
      return helper.getJWTUser();
    }
    return null;
  }

  /** Returns refresh token stored in localStorage. */
  getRefreshToken(): string {
    return localStorage.getItem(LOCALSTORAGE_REFRESH_KEY) || '';
  }

  private storeTokens(tokens: AuthTokens): void {
    localStorage.setItem(LOCALSTORAGE_AUTH_KEY, tokens.access_token);
    localStorage.setItem(LOCALSTORAGE_REFRESH_KEY, tokens.refresh_token);
    if (tokens.id_token) {
      localStorage.setItem(LOCALSTORAGE_ID_TOKEN_KEY, tokens.id_token);
    }
    this.checkTokenExpiration();
  }

  private checkTokenExpiration(): void {
    const token = this.getToken();
    if (token) {
      const helper = new JwtHelper(token);
      const expiration = helper.getTokenExpirationDate()?.getTime();
      const now = Date.now();
      if (expiration && expiration < now) {
        this.logout();
      } else {
        this._isAuthenticated.next(true);
        // Schedule refresh 1 minute before expiry, capped at REFRESH_DELAY for long-lived tokens.
        // Falls back to REFRESH_DELAY when expiration is undefined (e.g. e2e tests).
        const timeToExpiry = expiration ? expiration - now : REFRESH_DELAY;
        const timeout = Math.max(Math.min(timeToExpiry - REFRESH_BUFFER, REFRESH_DELAY), 0);
        this.timerSubscription?.unsubscribe();
        this.timerSubscription = timer(timeout)
          .pipe(switchMap(() => (this.getRefreshToken() ? this.refresh() : of(false))))
          .subscribe();
      }
    } else {
      this._isAuthenticated.next(false);
    }
  }

  private fetch<T>(
    url: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body?: any,
    extraHeaders?: { [key: string]: string },
    formUrlencoded?: boolean,
  ): Observable<T> {
    const headers: { [key: string]: string } = {
      'content-type': formUrlencoded ? 'application/x-www-form-urlencoded' : 'application/json',
      ...extraHeaders,
    };
    return fromFetch(url, {
      method: 'POST',
      selector: (response) => Promise.resolve(response),
      headers,
      body: formUrlencoded ? body : JSON.stringify(body),
    }).pipe(
      switchMap((response) => {
        if (!response.ok) {
          // Read the body now, while the response is still live: fromFetch aborts the
          // underlying request as soon as this observable is torn down (which happens as
          // part of error propagation), so a `.json()` read deferred to a downstream
          // catchError would race the abort and fail with "The user aborted a request".
          return from(response.json().catch(() => ({}))).pipe(
            switchMap((responseBody) => throwError(() => ({ status: response.status, body: responseBody }))),
          );
        }
        return from(response.clone().json());
      }),
    );
  }

  validateMagicToken(token: string, zone?: string): Observable<MagicAction> {
    let endpoint = this.getAuthUrl();
    if (zone) {
      endpoint = setZoneInRegionalUrl(endpoint, zone, this.nuclia.options.regionalPrefix);
    }
    return this.fetch(`${endpoint}/magic?token=${token}`);
  }
}
