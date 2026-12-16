import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  signal,
  ViewChild,
} from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import { AsyncPipe } from '@angular/common';
import {
  BackendConfigurationService,
  FeaturesService,
  getAppBaseUrl,
  LowerCaseInputDirective,
  NavigationService,
  OAuthLoginData,
  OAuthService,
  SAMLService,
} from '@flaps/core';
import { InputComponent, PaButtonModule, PaIconModule, PaTextFieldModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { PasswordInputComponent } from '@nuclia/sistema';
import { ReCaptchaV3Service } from 'ng-recaptcha-2';
import { SsoButtonsComponent } from '../sso/sso-buttons.component';
import { UserContainerComponent } from '../user-container/user-container.component';

@Component({
  selector: 'nus-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    UserContainerComponent,
    FormsModule,
    PaTextFieldModule,
    LowerCaseInputDirective,
    ReactiveFormsModule,
    PasswordInputComponent,
    PaIconModule,
    PaButtonModule,
    RouterLink,
    SsoButtonsComponent,
    AsyncPipe,
    TranslatePipe,
  ],
})
export class LoginComponent {
  @ViewChild('email', { static: false }) email: InputComponent | undefined;
  @ViewChild('password', { static: false }) password: PasswordInputComponent | undefined;
  @ViewChild('form', { static: false }) form: ElementRef | undefined;

  loginChallenge: string | undefined;
  loginData: OAuthLoginData | undefined;
  recaptchaToken = '';

  message = signal<string | null>(null);
  error: string | null = null;

  private static readonly POSITIVE_MESSAGES = new Set([
    'login.account_ready_please_login',
    'login.invite_accepted_please_login',
  ]);
  isPositiveMessage = computed(() => LoginComponent.POSITIVE_MESSAGES.has(this.message() || ''));

  loginValidationMessages = {
    email: {
      required: 'validation.required',
      email: 'validation.email',
    },
    password: {
      required: 'validation.required',
    },
  };

  loginForm = new FormGroup({
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
      updateOn: 'blur',
    }),
    password: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
  });
  get emailControl() {
    return this.loginForm.controls.email;
  }
  get passwordControl() {
    return this.loginForm.controls.password;
  }
  isLoggingIn = false;

  ssoUrl = this.loginForm.controls.email.valueChanges.pipe(
    distinctUntilChanged(),
    switchMap((email) => {
      const parts = (email || '').split('@');
      const domain = parts.length > 1 ? parts.pop() : undefined;
      return domain && domain.length > 0
        ? this.samlService.checkDomain(domain).pipe(catchError(() => of(undefined)))
        : of(undefined);
    }),
    map((result) => (result ? this.samlService.ssoUrl(result.token, this.loginChallenge) : undefined)),
  );
  isPDP = this.navigation.isPDP;
  brandName = this.backendConfig.getBrandName();

  signUpUrl = combineLatest([this.featuresService.unstable.progressComSignup, this.route.queryParams]).pipe(
    map(([hasProgressComSignup]) => {
      if (hasProgressComSignup) {
        return 'https://www.progress.com/agentic-rag/free-trial-sign-up';
      } else {
        const loginData: OAuthLoginData | null = this.route.snapshot.data['loginData'];
        return `${loginData?.came_from || this.oAuthService.getCameFrom()}/user/signup`;
      }
    }),
  );

  constructor(
    private oAuthService: OAuthService,
    private router: Router,
    private route: ActivatedRoute,
    private reCaptchaV3Service: ReCaptchaV3Service,
    public config: BackendConfigurationService,
    private samlService: SAMLService,
    private featuresService: FeaturesService,
    private backendConfig: BackendConfigurationService,
    private cdr: ChangeDetectorRef,
    private navigation: NavigationService,
  ) {
    if (this.config.useRemoteLogin()) {
      this.remoteLogin();
    }
    this.route.data.subscribe((data) => {
      if (data['loginData']?.['needs_initial_setpassword']) {
        this.router.navigate(['/user/recover'], {
          queryParamsHandling: 'merge',
          queryParams: { isPasswordInit: true },
        });
      }
    });
    this.route.queryParams.subscribe((params) => {
      this.loginChallenge = params['login_challenge'];

      // Get data from resolver - resolver handles skip_login auto-submit before component loads
      this.loginData = this.route.snapshot.data['loginData'];

      this.message.set(params['message'] || this.loginData?.message || null);

      if (!this.loginChallenge) {
        this.error = 'login.error.unknown_login_challenge';
      }
      if (params['error']) {
        this.message.set(params['error_description'] || 'login.error.' + params['error']);
      }
      if (this.loginData?.email && !this.loginData?.needs_signup) {
        this.emailControl.setValue(this.loginData.email);
        this.message.set('login.account_already_exists');
      }
    });
  }
  onEnterPressed(formField: string) {
    if (formField === 'email') {
      this.password!.hasFocus = true;
    }
  }

  login() {
    if (!this.loginForm.valid || this.isLoggingIn) return;
    const recaptchaKey = this.config.getRecaptchaKey();
    this.isLoggingIn = true;
    if (recaptchaKey) {
      this.reCaptchaV3Service.execute('login').subscribe({
        next: (token) => {
          if (!token) {
            this.message.set('login.error.invalid_validation');
            this.isLoggingIn = false;
            return;
          }
          this.oAuthLogin(token);
        },
        error: () => {
          this.message.set('login.error.invalid_validation');
          this.isLoggingIn = false;
        },
      });
    } else {
      this.oAuthLogin();
    }
  }

  oAuthLoginUrl() {
    return this.oAuthService.loginUrl();
  }

  oAuthLogin(token = '') {
    if (this.loginForm.valid) {
      this.recaptchaToken = token;
      // Flush the hidden token binding before the native form submission.
      this.cdr.detectChanges();
      this.form?.nativeElement.submit();
    }
  }

  private remoteLogin() {
    // Use the current origin, not a hardcoded one, so this works for any app/port.
    location.href = `${this.config.getAPIOrigin()}/redirect?redirect=${getAppBaseUrl()}`;
  }
}
