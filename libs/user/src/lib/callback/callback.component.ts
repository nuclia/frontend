import { ChangeDetectionStrategy, Component, DOCUMENT, inject, OnInit, signal } from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import {
  BackendConfigurationService,
  cutTrailingSlash,
  getAppBaseUrl,
  getSafeRedirectBaseUrl,
  SAMLService,
  SDKService,
  SsoService,
} from '@flaps/core';
import { TranslateService } from '@ngx-translate/core';
import { AuthTokens } from '@nuclia/core';
import { SisToastService } from '@nuclia/sistema';
import { take } from 'rxjs';
import { getLoginErrorMessageKey, isCameFromLegit } from '../login-error.util';
import { UserContainerComponent } from '../user-container';

const FORBIDDEN_RESTART_KEY = 'OAUTH_FORBIDDEN_RESTART';
const FORBIDDEN_RESTART_WINDOW_MS = 60_000;

@Component({
  selector: 'stf-user-callback',
  templateUrl: './callback.component.html',
  styleUrls: ['../_user-layout.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [UserContainerComponent],
})
export class CallbackComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly samlService = inject(SAMLService);
  private readonly ssoService = inject(SsoService);
  private readonly config = inject(BackendConfigurationService);
  private readonly document = inject(DOCUMENT);
  private readonly sdk = inject(SDKService);
  private readonly router = inject(Router);
  private readonly toaster = inject(SisToastService);
  private readonly translate = inject(TranslateService);

  // The SDK's auth client subscribes outside Angular's Router/HttpClient-instrumented paths,
  // so this must be a signal to auto-notify the zoneless CD scheduler on write.
  readonly message = signal<string | undefined>(undefined);

  ngOnInit() {
    const queryParams = this.route.snapshot.queryParams;
    if (queryParams['error']) {
      if (queryParams['error'] === 'request_forbidden' && this.canRestartAfterForbidden()) {
        // Hydra ties the login to the browser session that started the OAuth flow. A login_challenge carried by an
        // email link (setup/reset) and finished in another browser or private window has no CSRF cookie there.
        // Start a fresh flow in this browser instead of treating the user as unregistered.
        this.restartOAuthFromOriginatingApp(
          'login.error.session_expired',
          queryParams['state'] ? this.decodeCameFrom(queryParams['state']) : undefined,
        );
        return;
      }
      this.toaster.error(queryParams['error_description'] || 'login.error.oops');
      this.router.navigate(['/user/signup'], {
        relativeTo: this.route,
      });
      return;
    }

    // Handle second callback from migration flow with JWT tokens in the url
    // This is part of the legacy login flow. Once the saml flow is completed in the
    // auth app,  navigates to come_from with the tokens in the URL. This is triggerd in this
    // same component in `authenticate`, and then independently of saml or other sso, it ends
    // up here with the tokens in the URL.
    if (queryParams['token'] && queryParams['refresh_token']) {
      this.loadUrlToken();
      return;
    }

    if (this.route.snapshot.data['saml']) {
      // Returning from SAML authentication
      this.handleSAMLCallback();
    } else if (
      !this.route.snapshot.queryParamMap.get('token') &&
      (this.route.snapshot.data['google'] ||
        this.route.snapshot.data['github'] ||
        this.route.snapshot.data['microsoft'])
    ) {
      this.ssoLogin();
    } else if (queryParams['code'] && queryParams['state']) {
      // The raw returned state is still decodable even when it fails the localStorage
      // oauth_state check below (the mismatch is against what we expected, not the payload itself).
      const came_from = this.decodeCameFrom(queryParams['state']);
      this.sdk.nuclia.auth.processAuthorizationResponse(queryParams['code'], queryParams['state']).subscribe({
        next: (res) => {
          if (res.success) {
            const successCameFrom = res.state.came_from;
            const safeCameFrom = this.getSafeCameFrom(successCameFrom);
            const awsMarketplaceFlow = res.state['aws_marketplace_flow'];
            if (awsMarketplaceFlow === 'setup' || awsMarketplaceFlow === 'login') {
              this.navigateAfterAwsMarketplaceLogin(awsMarketplaceFlow, res.state['aws_marketplace_account_id']);
            } else if (
              res.state.saml_ref &&
              successCameFrom &&
              isCameFromLegit(successCameFrom, this.config.getAPIOrigin())
            ) {
              this.authenticate(
                {
                  access_token: this.sdk.nuclia.auth.getToken(),
                  refresh_token: this.sdk.nuclia.auth.getRefreshToken(),
                },
                queryParams['state'],
              );
            } else if (safeCameFrom && !this.isCurrentApp(safeCameFrom)) {
              window.location.href = safeCameFrom;
            } else {
              this.navigateAfterLogin(res.state?.['redirect_after_eula']);
            }
          } else {
            this.toaster.error('login.error.device_mismatch');
            this.restartOAuthFromOriginatingApp('login.error.device_mismatch', came_from);
          }
        },
        error: () => {
          this.toaster.error('login.error.device_mismatch');
          this.restartOAuthFromOriginatingApp('login.error.device_mismatch', came_from);
        },
      });
    } else {
      this.router.navigate(['/user/signup'], {
        relativeTo: this.route,
      });
    }
  }

  loadUrlToken() {
    this.route.queryParams.pipe(take(1)).subscribe((params) =>
      this.authenticate({
        access_token: params['token'],
        refresh_token: params['refresh_token'] || '',
      }),
    );
  }

  handleSAMLCallback(): void {
    const consentUrl = this.route.snapshot.queryParamMap.get('consent_url');
    const token = this.route.snapshot.queryParamMap.get('token');
    const state = this.route.snapshot.queryParamMap.get('state');
    if (consentUrl) {
      // OAuth flow: navigate to consent challenge URL, guarding against an off-domain redirect
      this.document.location.href = isCameFromLegit(consentUrl, this.config.getAPIOrigin()) ? consentUrl : '/';
    } else if (token) {
      // Regular flow: exchange token for access token and authenticate
      this.samlService.getToken(token).subscribe((authTokens) => {
        this.authenticate(authTokens, state || undefined);
      });
    } else {
      // No valid parameters
      this.toaster.error('login.error.oops');
      this.router.navigate(['/user/signup'], {
        relativeTo: this.route,
      });
    }
  }

  ssoLogin(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    const state = this.route.snapshot.queryParamMap.get('state');

    if (code !== null && state !== null) {
      this.ssoService.login(code, state).subscribe({
        next: (response) => {
          // Check if this is an OAuth flow (login_challenge present in state)
          const decodedState = this.ssoService.decodeState(state);
          const isOAuthFlow = !!decodedState['login_challenge'];

          // If OAuth flow and response contains consent_url, redirect to it
          if (isOAuthFlow && response.consent_url) {
            this.document.location.href = response.consent_url;
          } else if (response.access_token && response.refresh_token) {
            // Regular flow: authenticate with tokens
            this.authenticate(
              {
                access_token: response.access_token,
                refresh_token: response.refresh_token,
              },
              state,
            );
          } else {
            // Invalid response
            this.router.navigate(['/user/signup'], {
              relativeTo: this.route,
              queryParams: { error: 'invalid_response' },
            });
          }
        },
        error: (error) => {
          const code = error.body?.error_code || error.body?.detail;
          if (code === 'login_challenge_expired_or_invalid') {
            // The login_challenge outlived by the time spent on the provider's own login/MFA
            // screens. Restart the OAuth flow with fresh state instead of dead-ending on signup.
            this.toaster.error('login.error.session_expired');
            this.restartOAuthFromOriginatingApp('login.error.session_expired', this.decodeCameFrom(state));
          } else if (error.message === 'Invalid state') {
            this.toaster.error('Authentication configuration error. Please contact support if this persists.');
            this.message.set(this.translate.instant('login.error.oops'));
          } else {
            // /user/signup doesn't read an `error` query param, so render inline instead of redirecting there.
            const fallback = error.status === 412 ? 'login.error.no_personal_email' : 'login.error.oops';
            this.message.set(
              this.translate.instant(getLoginErrorMessageKey(code, fallback), {
                provider: this.getProvider(),
              }),
            );
          }
        },
      });
    }
  }

  // Guards against a restart loop if Hydra keeps refusing the request.
  private canRestartAfterForbidden(): boolean {
    const lastRestart = Number(sessionStorage.getItem(FORBIDDEN_RESTART_KEY));
    if (lastRestart && Date.now() - lastRestart < FORBIDDEN_RESTART_WINDOW_MS) {
      return false;
    }
    sessionStorage.setItem(FORBIDDEN_RESTART_KEY, String(Date.now()));
    return true;
  }

  private getProvider() {
    if (this.route.snapshot.data['google']) {
      return 'Google';
    } else if (this.route.snapshot.data['github']) {
      return 'GitHub';
    } else if (this.route.snapshot.data['microsoft']) {
      return 'Microsoft';
    }
    return undefined;
  }

  private authenticate(token: AuthTokens, state?: string): void {
    this.sdk.nuclia.auth.authenticate(token);
    const decodedState = state ? this.ssoService.decodeState(state) : undefined;
    const came_from = this.getSafeCameFrom(decodedState?.['came_from']);
    if (came_from && !this.isCurrentApp(came_from)) {
      window.location.href = `${came_from}${window.location.pathname}?token=${token.access_token}&refresh_token=${token.refresh_token}`;
    } else {
      this.navigateAfterLogin(decodedState?.['redirect_after_eula']);
    }
  }

  private navigateAfterAwsMarketplaceLogin(flow: 'setup' | 'login', accountId?: string): void {
    const queryParams: Record<string, string> = { aws_marketplace_flow: flow };
    if (flow === 'setup' && accountId) {
      queryParams['aws_marketplace_account_id'] = accountId;
    }
    this.router.navigate(['/setup_account'], { queryParams });
  }

  // `came_from` comes from the client-supplied state: only the origin and a known app base path are kept.
  private getSafeCameFrom(cameFrom?: string): string | null {
    return cameFrom ? getSafeRedirectBaseUrl(cameFrom, this.config.getAPIOrigin()) : null;
  }

  // Several apps can share an origin (e.g. `/rag` and `/admin` on the platform host), so compare origin + base path.
  private isCurrentApp(cameFrom: string): boolean {
    return cutTrailingSlash(cameFrom) === getAppBaseUrl();
  }

  private decodeCameFrom(state: string): string | undefined {
    try {
      return this.ssoService.decodeState(state)['came_from'];
    } catch {
      return undefined;
    }
  }

  // The auth app has no real OAuth client_id of its own; the flow must be (re)started from
  // the originating app (came_from) itself. Land on its root instead of a specific route
  // (e.g. /user/login-redirect) so we don't assume a route convention product teams may not share.
  private restartOAuthFromOriginatingApp(message: string, came_from?: string): void {
    const safeCameFrom = this.getSafeCameFrom(came_from);
    if (safeCameFrom) {
      const url = new URL(`${safeCameFrom}/`);
      url.searchParams.set('message', message);
      this.document.location.href = url.toString();
    } else {
      this.sdk.nuclia.auth.redirectToOAuth({ message });
    }
  }

  private navigateAfterLogin(redirect_after_eula?: string) {
    if (redirect_after_eula) {
      this.router.navigate(['/eula'], { queryParams: { redirect_after_eula } });
    } else {
      this.router.navigate(['/']);
    }
  }
}
