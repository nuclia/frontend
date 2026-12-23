import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingService, CancellationFeedback, NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaTextFieldModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { UserContainerComponent } from '@nuclia/user';
import { map, switchMap, take } from 'rxjs';

@Component({
  selector: 'app-feedback',
  templateUrl: './feedback.component.html',
  styleUrls: ['./feedback.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    UserContainerComponent,
    PaTogglesModule,
    PaTextFieldModule,
    PaButtonModule,
    SpinnerComponent,
    TranslatePipe,
  ],
})
export class FeedbackComponent {
  private sdk = inject(SDKService);
  feedback?: CancellationFeedback;
  comment = '';
  loading = false;

  constructor(
    private toaster: SisToastService,
    private billingService: BillingService,
    private route: ActivatedRoute,
    private navigation: NavigationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  cancelSubscription() {
    this.loading = true;
    this.route.queryParamMap
      .pipe(
        take(1),
        map((params) => params.get('account') || ''),
        switchMap((slug) => this.sdk.nuclia.db.getAccount(slug)),
        switchMap((account) => {
          this.sdk.account = account; // Billing service only works if account is set
          return this.billingService
            .cancelSubscription({
              feedback: this.feedback,
              comment: this.comment || undefined,
            })
            .pipe(map(() => account));
        }),
      )
      .subscribe({
        next: (account) => {
          this.router.navigate([`${this.navigation.getBillingUrl(account.slug)}/my-subscription`]);
          this.toaster.success('billing.subscription-ended');
        },
        error: () => {
          this.loading = false;
          this.cdr.markForCheck();
          this.toaster.error('billing.unsubscribe-error');
        },
      });
  }
}
