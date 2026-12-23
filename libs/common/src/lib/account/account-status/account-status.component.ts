import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, inject, Inject, Output } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FeaturesService, NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaIconModule } from '@guillotinaweb/pastanaga-angular';
import { WINDOW } from '@ng-web-apis/common';
import { TranslatePipe } from '@ngx-translate/core';
import { SisModalService } from '@nuclia/sistema';
import { differenceInDays } from 'date-fns';
import { combineLatest, filter, map, switchMap, take } from 'rxjs';

const TRIAL_ALERT = 'NUCLIA_TRIAL_ALERT';

@Component({
  selector: 'app-account-status',
  imports: [CommonModule, RouterModule, TranslatePipe, PaButtonModule, PaIconModule],
  templateUrl: './account-status.component.html',
  styleUrls: ['./account-status.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountStatusComponent {
  private sdk = inject(SDKService);
  @Output() upgradeClick = new EventEmitter<void>();

  isTrial = this.features.isTrial;
  accountType = this.sdk.currentAccount.pipe(map((account) => account.type));
  upgradeUrl = this.sdk.currentAccount.pipe(map((account) => this.navigation.getUpgradeUrl(account.slug)));
  daysLeft = this.sdk.currentAccount.pipe(
    filter((account) => !!account.trial_expiration_date),
    map((account) => {
      const expiration = new Date(`${account.trial_expiration_date}+00:00`);
      const now = new Date();
      return differenceInDays(expiration, now) + 1;
    }),
  );
  canExtendTrial = combineLatest([this.daysLeft, this.isTrial]).pipe(
    map(([daysLeft, isTrial]) => isTrial && daysLeft <= 5),
  );
  trialExpired = combineLatest([this.sdk.currentAccount, this.isTrial]).pipe(
    map(([account, isTrial]) => {
      if (!isTrial || !account.trial_expiration_date) return false;
      const expiration = new Date(`${account.trial_expiration_date}+00:00`);
      const now = new Date();
      return expiration < now;
    }),
  );
  canUpgrade = this.features.canUpgrade;

  constructor(
    private navigation: NavigationService,
    private modalService: SisModalService,
    private features: FeaturesService,
    @Inject(WINDOW) private window: Window,
  ) {
    this.checkIfTrialExpired();
  }

  contact() {
    this.window.location.href = 'mailto:Sales.AgenticRAG@progress.com';
  }

  onUpgrade() {
    if (this.upgradeClick.observed) {
      this.upgradeClick.emit();
      return;
    }

    this.upgradeUrl.pipe(take(1)).subscribe((upgradeUrl) => {
      this.navigation.navigateExternal(upgradeUrl, { withFromApp: true });
    });
  }

  checkIfTrialExpired() {
    this.trialExpired
      .pipe(
        take(1),
        filter((isExpired) => isExpired),
        switchMap(() => this.sdk.currentAccount.pipe(take(1))),
      )
      .subscribe((account) => {
        const ids = localStorage.getItem(TRIAL_ALERT) || '';
        if (!ids.split(',').includes(account.id)) {
          this.showEndOfTrialAlert();
          localStorage.setItem(TRIAL_ALERT, ids ? `${ids},${account.id}` : account.id);
        }
      });
  }

  showEndOfTrialAlert() {
    this.modalService
      .openConfirm({
        title: 'account.free_trial_ended.title',
        description: 'account.free_trial_ended.description',
        cancelLabel: 'billing.contact',
        confirmLabel: 'billing.upgrade',
      })
      .onClose.pipe(
        take(1),
        switchMap((result) =>
          this.upgradeUrl.pipe(
            take(1),
            map((upgradeUrl) => ({ result, upgradeUrl })),
          ),
        ),
      )
      .subscribe(({ result, upgradeUrl }) => {
        if (result === true) {
          this.navigation.navigateExternal(upgradeUrl, { withFromApp: true });
        } else if (result === false) {
          this.contact();
        }
      });
  }
}
