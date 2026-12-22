import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  OnInit,
  ViewEncapsulation,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AccountBudget, BillingService, NavigationService, STFUtils } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { TranslatePipe } from '@ngx-translate/core';
import { KnowledgeBoxCreation, LearningConfigurations } from '@nuclia/core';
import { SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { UserContainerComponent } from '@nuclia/user';
import { of, ReplaySubject, switchMap, take, tap } from 'rxjs';
import {
  EmbeddingModelStepComponent,
  LearningConfigurationForm,
  OnboardingService,
  ZoneStepComponent,
} from '../onboarding';
import { AwsSetupAccountComponent } from './aws-setup-account/aws-setup-account.component';
import { Step1BudgetComponent } from './step1-budget/step1-budget.component';

@Component({
  imports: [
    CommonModule,
    Step1BudgetComponent,
    UserContainerComponent,
    ZoneStepComponent,
    EmbeddingModelStepComponent,
    TranslatePipe,
    SpinnerComponent,
    AwsSetupAccountComponent,
  ],
  templateUrl: './aws-onboarding.component.html',
  styleUrl: './aws-onboarding.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AwsOnboardingComponent implements OnInit {
  private sdk = inject(SDKService);
  step = -1;

  account = this.sdk.currentAccount;
  zone = '';
  learningSchemasByZone: { [zone: string]: LearningConfigurations } = {};
  learningSchema = new ReplaySubject<LearningConfigurations>(1);
  learningConfig?: LearningConfigurationForm;

  constructor(
    private cdr: ChangeDetectorRef,
    private billing: BillingService,
    private toast: SisToastService,
    private navigation: NavigationService,
    private onboardingService: OnboardingService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit() {
    if (this.route.snapshot.queryParamMap.get('aws_marketplace_flow') === 'setup') {
      this.step = 1;
    }
  }

  goBack() {
    if (this.step > 1) {
      this.step = this.step - 1;
    }
  }

  goToBudget() {
    this.step = 1;
    this.cdr.markForCheck();
  }

  setupBudget(data: Partial<AccountBudget>) {
    this.billing.modifySubscription(data, true).subscribe({
      next: () => {
        this.step = 4;
        this.cdr.markForCheck();
      },
      error: () => {
        this.toast.warning('onboarding.aws.monthly-budget.set-up-error');
        this.step = 4;
        this.cdr.markForCheck();
      },
    });
  }

  storeZoneAndGoNext(zone: string) {
    this.zone = zone;
    this.account
      .pipe(
        take(1),
        switchMap((account) =>
          this.learningSchemasByZone[zone]
            ? of(this.learningSchemasByZone[zone])
            : this.sdk.nuclia.db
                .getLearningSchema(account.id, zone)
                .pipe(tap((schema) => (this.learningSchemasByZone[zone] = schema))),
        ),
      )
      .subscribe((schema) => {
        this.learningSchema.next(schema);
        this.step++;
        this.cdr.markForCheck();
      });
  }

  storeLearningConfigAndGoNext(config: LearningConfigurationForm) {
    this.learningConfig = config;
    this.step++;
    this.finalStepDone();
  }

  finalStepDone() {
    if (!this.learningConfig) {
      return;
    }
    this.account
      .pipe(
        take(1),
        switchMap((account) => {
          const kbName = this.onboardingService.knowledgeBoxKbName;
          const kbConfig: KnowledgeBoxCreation = {
            slug: STFUtils.generateSlug(kbName),
            title: kbName,
            learning_configuration: this.learningConfig,
            enforce_security: true,
          };
          return this.sdk.nuclia.db.createKnowledgeBox(account.id, kbConfig, this.zone).pipe(
            tap(() => {
              this.sdk.refreshKbList();
              this.navigation.navigateExternal(this.navigation.getAccountManageUrl(account.slug), {
                queryParams: { setup: 'invite-collaborators' },
                withFromApp: true,
              });
            }),
          );
        }),
      )
      .subscribe();
  }
}
