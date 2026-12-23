import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, inject, Output } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { STFUtils } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaTextFieldModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Account, AuthTokens } from '@nuclia/core';
import { SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { Observable, of, switchMap, take } from 'rxjs';
import { AwsOnboardingPayload, Step1Component } from '../../onboarding';

interface SetupAccountPayload {
  customer_token: string;
  account_slug?: string;
  customer_data?: AwsOnboardingPayload;
}

interface AwsMarketplaceAuthRef {
  auth_ref: string;
  nonce: string;
  account_id: string;
}

@Component({
  selector: 'app-aws-setup-account',
  imports: [CommonModule, TranslatePipe, PaTextFieldModule, PaButtonModule, SpinnerComponent, Step1Component],
  templateUrl: './aws-setup-account.component.html',
  styleUrl: './aws-setup-account.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AwsSetupAccountComponent {
  sdk = inject(SDKService);
  toaster = inject(SisToastService);
  translate = inject(TranslateService);
  route = inject(ActivatedRoute);
  cdr = inject(ChangeDetectorRef);

  creatingAccount = false;

  // pa-select should be rendered once translations are ready, otherwise the selected value is hidden
  translationsReady = this.translate.get('any');

  @Output() next = new EventEmitter<Account>();

  submit(data: AwsOnboardingPayload, firstAttempt = true) {
    this.creatingAccount = true;
    this.cdr.markForCheck();
    let accountSlug = STFUtils.generateSlug(data.company);
    if (!firstAttempt) {
      accountSlug = `${accountSlug}-${STFUtils.generateRandomSlugSuffix()}`;
    }
    this.route.queryParams
      .pipe(
        take(1),
        switchMap((queryParams) => {
          const payload = {
            customer_token: queryParams['customer_token'],
            account_slug: accountSlug,
            customer_data: data,
          };
          return this.setupAccount(payload);
        }),
      )
      .subscribe({
        next: (result) => {
          if ('auth_ref' in result) {
            this.sdk.nuclia.auth.redirectToOAuth(
              {
                aws_marketplace_ref: result.auth_ref,
                aws_marketplace_nonce: result.nonce,
                aws_marketplace_flow: 'setup',
                aws_marketplace_account_id: result.account_id,
              },
              { prompt: 'login' },
            );
          } else {
            this.next.emit(result);
          }
        },
        error: (error) => {
          if (firstAttempt && error?.body?.error_code === 'AWS_MP_ACCOUNT_SLUG_ALREADY_EXISTS') {
            this.submit(data, false);
          } else {
            this.creatingAccount = false;
            this.cdr.markForCheck();
            this.toaster.error(error?.status === 409 ? 'onboarding.aws.email-error' : 'login.error.oops');
          }
        },
      });
  }

  setupAccount(payload: SetupAccountPayload): Observable<AwsMarketplaceAuthRef | Account> {
    return this.sdk.nuclia.rest
      .post<AwsMarketplaceAuthRef | (AuthTokens & { account_id: string })>(`/marketplace/aws/setup_account`, payload)
      .pipe(
        switchMap((result) => {
          // Legacy accounting response, kept until every accounting deployment returns an OAuth login reference.
          if ('access_token' in result) {
            this.sdk.nuclia.auth.authenticate(result);
            return this.sdk.setCurrentAccount(result.account_id);
          }
          return of(result);
        }),
      );
  }
}
