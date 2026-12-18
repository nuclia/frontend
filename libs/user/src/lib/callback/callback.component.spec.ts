import type { Mock } from 'vitest';
import { DOCUMENT } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router, RouterModule } from '@angular/router';
import { BackendConfigurationService, SAMLService, SDKService, SsoService } from '@flaps/core';
import { TranslateService } from '@ngx-translate/core';
import { SisToastService } from '@nuclia/sistema';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { isCameFromLegit } from '../login-error.util';
import { CallbackComponent } from './callback.component';

describe('CallbackComponent', () => {
  let component: CallbackComponent;
  let fixture: ComponentFixture<CallbackComponent>;

  let route: ActivatedRoute;
  let router: { navigate: Mock };
  let samlService: { getToken: Mock };
  let ssoService: { login: Mock; decodeState: Mock };
  let config: { getAPIOrigin: Mock };
  let sdk: {
    nuclia: {
      auth: {
        authenticate: Mock;
        getToken: Mock;
        getRefreshToken: Mock;
        processAuthorizationResponse: Mock;
        redirectToOAuth: Mock;
      };
    };
  };
  let toaster: { error: Mock };
  let translate: { instant: Mock };
  let mockLocation: { href: string };
  let documentMock: Document;

  let snapshotQueryParams: Record<string, any>;
  let snapshotData: Record<string, any>;
  let queryParams$: BehaviorSubject<Record<string, any>>;

  const createComponent = async () => {
    await TestBed.configureTestingModule({
      imports: [RouterModule.forRoot([])],
      providers: [
        { provide: ActivatedRoute, useValue: route },
        { provide: Router, useValue: router },
        { provide: SAMLService, useValue: samlService },
        { provide: SsoService, useValue: ssoService },
        { provide: BackendConfigurationService, useValue: config },
        { provide: SDKService, useValue: sdk },
        { provide: SisToastService, useValue: toaster },
        { provide: TranslateService, useValue: translate },
        { provide: DOCUMENT, useValue: documentMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CallbackComponent);
    component = fixture.componentInstance;
  };

  beforeEach(() => {
    snapshotQueryParams = {};
    snapshotData = {};
    queryParams$ = new BehaviorSubject<Record<string, any>>({});

    route = {
      queryParams: queryParams$.asObservable(),
      snapshot: {
        get queryParams() {
          return snapshotQueryParams;
        },
        get data() {
          return snapshotData;
        },
        get queryParamMap() {
          return convertToParamMap(snapshotQueryParams);
        },
      },
    } as unknown as ActivatedRoute;

    router = { navigate: vi.fn() };
    samlService = { getToken: vi.fn(() => of({ access_token: 'saml-access', refresh_token: 'saml-refresh' })) };
    ssoService = {
      login: vi.fn(() => of({ access_token: 'sso-access', refresh_token: 'sso-refresh' })),
      decodeState: vi.fn(() => ({ came_from: undefined })),
    };
    config = {
      getAPIOrigin: vi.fn(() => 'https://api.progress.cloud'),
    };
    sdk = {
      nuclia: {
        auth: {
          authenticate: vi.fn(),
          getToken: vi.fn(() => 'saml-oauth-access'),
          getRefreshToken: vi.fn(() => 'saml-oauth-refresh'),
          processAuthorizationResponse: vi.fn(() => of({ success: true, state: {} })),
          redirectToOAuth: vi.fn(),
        },
      },
    };
    toaster = { error: vi.fn() };
    translate = { instant: vi.fn((key) => key) };
    mockLocation = { href: '' };
    // Proxy the real document so TestBed can still render the component (it needs the real
    // querySelectorAll/createElement etc.), while `location` is stubbed to avoid jsdom's
    // "not implemented: navigation" console noise when the component assigns `location.href`.
    documentMock = new Proxy(document, {
      get(target, prop) {
        if (prop === 'location') {
          return mockLocation;
        }
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    vi.clearAllMocks();
  });

  it('should create', async () => {
    await createComponent();
    expect(component).toBeTruthy();
  });

  it('should handle error query params and navigate to signup', async () => {
    snapshotQueryParams = { error: 'access_denied', error_description: 'denied' };
    await createComponent();

    component.ngOnInit();

    expect(toaster.error).toHaveBeenCalledWith('denied');
    expect(router.navigate).toHaveBeenCalledWith(['/user/signup'], { relativeTo: route });
  });

  it('should restart the OAuth flow from the originating app on request_forbidden', async () => {
    sessionStorage.clear();
    snapshotQueryParams = { error: 'request_forbidden', error_description: 'No CSRF value', state: 'state-1' };
    ssoService.decodeState.mockReturnValue({ came_from: window.location.origin });
    await createComponent();

    component.ngOnInit();

    expect(router.navigate).not.toHaveBeenCalled();
    const url = new URL(mockLocation.href);
    expect(url.origin).toBe(window.location.origin);
    expect(url.searchParams.get('message')).toBe('login.error.session_expired');
  });

  it('should fall back to signup when request_forbidden repeats right after a restart', async () => {
    sessionStorage.setItem('OAUTH_FORBIDDEN_RESTART', String(Date.now()));
    snapshotQueryParams = { error: 'request_forbidden', error_description: 'No CSRF value' };
    await createComponent();

    component.ngOnInit();

    expect(router.navigate).toHaveBeenCalledWith(['/user/signup'], { relativeTo: route });
    sessionStorage.clear();
  });

  it('should call loadUrlToken when token and refresh_token are present', async () => {
    snapshotQueryParams = { token: 'a', refresh_token: 'b' };
    await createComponent();
    const loadUrlTokenSpy = vi.spyOn(component, 'loadUrlToken');

    component.ngOnInit();

    expect(loadUrlTokenSpy).toHaveBeenCalled();
  });

  it('should call handleSAMLCallback when saml flag is present', async () => {
    snapshotData = { saml: true };
    await createComponent();
    const handleSAMLSpy = vi.spyOn(component, 'handleSAMLCallback');

    component.ngOnInit();

    expect(handleSAMLSpy).toHaveBeenCalled();
  });

  it('should call ssoLogin for social login callbacks without token', async () => {
    snapshotData = { google: true };
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    await createComponent();
    const ssoLoginSpy = vi.spyOn(component, 'ssoLogin');

    component.ngOnInit();

    expect(ssoLoginSpy).toHaveBeenCalled();
  });

  it('should navigate home when processAuthorizationResponse succeeds without came_from', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(of({ success: true, state: {} }));
    await createComponent();

    component.ngOnInit();

    expect(sdk.nuclia.auth.processAuthorizationResponse).toHaveBeenCalledWith('code-1', 'state-1');
    expect(router.navigate).toHaveBeenCalledWith(['/']);
  });

  describe('when the app shares its origin with another app under a base path', () => {
    const originalLocation = window.location;
    let location: { href: string };

    beforeEach(() => {
      location = { href: 'https://platform.progress.cloud/admin/user/callback' };
      Object.defineProperty(window, 'location', { configurable: true, value: location });
      const base = document.createElement('base');
      base.setAttribute('href', 'https://platform.progress.cloud/admin/');
      document.head.appendChild(base);
      snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    });

    afterEach(() => {
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
      document.head.querySelector('base')?.remove();
    });

    it('should stay in the app when came_from is its own base URL', async () => {
      sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
        of({
          success: true,
          state: { came_from: 'https://platform.progress.cloud/admin', redirect_after_eula: 'platform' },
        }),
      );
      await createComponent();

      component.ngOnInit();

      expect(router.navigate).toHaveBeenCalledWith(['/eula'], { queryParams: { redirect_after_eula: 'platform' } });
      expect(location.href).toBe('https://platform.progress.cloud/admin/user/callback');
    });

    it('should leave the app when came_from is the bare origin, which belongs to the other app', async () => {
      sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
        of({ success: true, state: { came_from: 'https://platform.progress.cloud' } }),
      );
      await createComponent();

      component.ngOnInit();

      expect(router.navigate).not.toHaveBeenCalled();
      expect(location.href).toBe('https://platform.progress.cloud');
    });

    it('should keep a known app base path but drop any other path from came_from', async () => {
      sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
        of({ success: true, state: { came_from: 'https://platform.progress.cloud/rag' } }),
      );
      await createComponent();
      component.ngOnInit();
      expect(location.href).toBe('https://platform.progress.cloud/rag');

      sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
        of({ success: true, state: { came_from: 'https://platform.progress.cloud/some/section?x=1' } }),
      );
      component.ngOnInit();
      expect(location.href).toBe('https://platform.progress.cloud');
    });
  });

  it('should forward tokens to the target app after the SAML OAuth flow', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'saml-oauth-state' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
      of({ success: true, state: { saml_ref: 'single-use-ref', came_from: 'https://app.progress.cloud' } }),
    );
    await createComponent();
    const authenticateSpy = vi.spyOn(component as any, 'authenticate');

    component.ngOnInit();

    expect(authenticateSpy).toHaveBeenCalledWith(
      { access_token: 'saml-oauth-access', refresh_token: 'saml-oauth-refresh' },
      'saml-oauth-state',
    );
  });

  it('should resume the AWS Marketplace setup flow after the OAuth flow', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'aws-state' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
      of({
        success: true,
        state: {
          aws_marketplace_flow: 'setup',
          aws_marketplace_account_id: 'account-1',
          came_from: window.location.origin,
        },
      }),
    );
    await createComponent();

    component.ngOnInit();

    expect(router.navigate).toHaveBeenCalledWith(['/setup_account'], {
      queryParams: { aws_marketplace_flow: 'setup', aws_marketplace_account_id: 'account-1' },
    });
  });

  it('should resume the AWS Marketplace login flow after the OAuth flow', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'aws-state' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(
      of({ success: true, state: { aws_marketplace_flow: 'login', came_from: window.location.origin } }),
    );
    await createComponent();

    component.ngOnInit();

    expect(router.navigate).toHaveBeenCalledWith(['/setup_account'], {
      queryParams: { aws_marketplace_flow: 'login' },
    });
  });

  it('should handle failed processAuthorizationResponse result', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(of({ success: false, state: {} }));
    await createComponent();

    component.ngOnInit();

    expect(toaster.error).toHaveBeenCalledWith('login.error.device_mismatch');
    expect(sdk.nuclia.auth.redirectToOAuth).toHaveBeenCalledWith({ message: 'login.error.device_mismatch' });
  });

  it('should handle processAuthorizationResponse error', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    sdk.nuclia.auth.processAuthorizationResponse.mockReturnValue(throwError(() => new Error('oauth error')));
    await createComponent();

    component.ngOnInit();

    expect(toaster.error).toHaveBeenCalledWith('login.error.device_mismatch');
    expect(sdk.nuclia.auth.redirectToOAuth).toHaveBeenCalledWith({ message: 'login.error.device_mismatch' });
  });

  it('should navigate to signup when callback params are unsupported', async () => {
    await createComponent();

    component.ngOnInit();

    expect(router.navigate).toHaveBeenCalledWith(['/user/signup'], { relativeTo: route });
  });

  it('should load URL token and authenticate once', async () => {
    await createComponent();
    const authenticateSpy = vi.spyOn(component as any, 'authenticate');
    queryParams$.next({ token: 'url-access', refresh_token: 'url-refresh' });

    component.loadUrlToken();

    expect(authenticateSpy).toHaveBeenCalledWith({ access_token: 'url-access', refresh_token: 'url-refresh' });
  });

  it('should redirect to consent url in handleSAMLCallback when it is same-domain', async () => {
    snapshotQueryParams = { consent_url: 'https://oauth.progress.cloud/consent' };
    await createComponent();

    component.handleSAMLCallback();

    expect(samlService.getToken).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(mockLocation.href).toBe('https://oauth.progress.cloud/consent');
  });

  it('should reject an off-domain consent_url in handleSAMLCallback', async () => {
    snapshotQueryParams = { consent_url: 'https://evil.example.com/consent' };
    await createComponent();

    component.handleSAMLCallback();

    expect(samlService.getToken).not.toHaveBeenCalled();
    expect(mockLocation.href).toBe('/');
  });

  it('should exchange saml token and authenticate in handleSAMLCallback', async () => {
    snapshotQueryParams = { token: 'saml-token', state: 'state-1' };
    await createComponent();
    const authenticateSpy = vi.spyOn(component as any, 'authenticate');

    component.handleSAMLCallback();

    expect(samlService.getToken).toHaveBeenCalledWith('saml-token');
    expect(authenticateSpy).toHaveBeenCalledWith(
      { access_token: 'saml-access', refresh_token: 'saml-refresh' },
      'state-1',
    );
  });

  it('should handle missing saml callback params', async () => {
    await createComponent();

    component.handleSAMLCallback();

    expect(toaster.error).toHaveBeenCalledWith('login.error.oops');
    expect(router.navigate).toHaveBeenCalledWith(['/user/signup'], { relativeTo: route });
  });

  it('should redirect to consent url for OAuth social flow in ssoLogin', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.decodeState.mockReturnValue({ login_challenge: 'challenge-1', came_from: 'https://app.progress.cloud' });
    ssoService.login.mockReturnValue(of({ consent_url: 'https://oauth.here/consent' }));
    await createComponent();

    component.ssoLogin();

    expect(ssoService.login).toHaveBeenCalledWith('code-1', 'state-1');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should authenticate with tokens for regular social flow in ssoLogin', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.decodeState.mockReturnValue({ came_from: undefined });
    ssoService.login.mockReturnValue(of({ access_token: 'sso-access', refresh_token: 'sso-refresh' }));
    await createComponent();
    const authenticateSpy = vi.spyOn(component as any, 'authenticate');

    component.ssoLogin();

    expect(authenticateSpy).toHaveBeenCalledWith(
      { access_token: 'sso-access', refresh_token: 'sso-refresh' },
      'state-1',
    );
  });

  it('should navigate with invalid_response when sso response is malformed', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.decodeState.mockReturnValue({ came_from: undefined });
    ssoService.login.mockReturnValue(of({}));
    await createComponent();

    component.ssoLogin();

    expect(router.navigate).toHaveBeenCalledWith(['/user/signup'], {
      relativeTo: route,
      queryParams: { error: 'invalid_response' },
    });
  });

  it('should map sso login error status 412 to no_personal_email inline', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.login.mockReturnValue(throwError(() => ({ status: 412 })));
    await createComponent();

    component.ssoLogin();

    expect(translate.instant).toHaveBeenCalledWith('login.error.no_personal_email', { provider: undefined });
    expect(component.message()).toBe('login.error.no_personal_email');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should map invalid state error to a toast and inline oops message', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.login.mockReturnValue(throwError(() => ({ message: 'Invalid state' })));
    await createComponent();

    component.ssoLogin();

    expect(toaster.error).toHaveBeenCalledWith(
      'Authentication configuration error. Please contact support if this persists.',
    );
    expect(component.message()).toBe('login.error.oops');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should map unknown sso login errors to an inline oops message', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.login.mockReturnValue(throwError(() => ({ status: 500 })));
    await createComponent();

    component.ssoLogin();

    expect(component.message()).toBe('login.error.oops');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should display a message in ssoLogin when error_code is user_not_registered', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.login.mockReturnValue(
      throwError(() => ({
        status: 403,
        body: { error_code: 'user_not_registered', detail: 'No account is registered with this email.' },
      })),
    );
    await createComponent();

    component.ssoLogin();

    expect(component.message()).toBe('login.error.user_not_registered');
  });

  it('should fall back to the legacy detail string when error_code is absent', async () => {
    snapshotQueryParams = { code: 'code-1', state: 'state-1' };
    ssoService.login.mockReturnValue(throwError(() => ({ status: 403, body: { detail: 'user_not_registered' } })));
    await createComponent();

    component.ssoLogin();

    expect(component.message()).toBe('login.error.user_not_registered');
  });

  it('should do nothing in ssoLogin when code or state are missing', async () => {
    await createComponent();

    component.ssoLogin();

    expect(ssoService.login).not.toHaveBeenCalled();
  });

  it('should authenticate and navigate home when came_from is absent', async () => {
    await createComponent();
    ssoService.decodeState.mockReturnValue({});

    (component as any).authenticate({ access_token: 'a', refresh_token: 'b' }, 'state-1');

    expect(sdk.nuclia.auth.authenticate).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'b' });
    expect(router.navigate).toHaveBeenCalledWith(['/']);
  });

  it('should validate came_from domains correctly', async () => {
    await createComponent();

    expect(isCameFromLegit('https://app.progress.cloud/path', config.getAPIOrigin())).toBe(true);
    expect(isCameFromLegit('https://evil.example.com/path', config.getAPIOrigin())).toBe(false);
  });
});
