import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

// eslint-disable-next-line @nx/enforce-module-boundaries
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { ModalRef, PaButtonModule, PaIconModule, PaModalModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BadgeComponent } from '@nuclia/sistema';
import { map } from 'rxjs';
import { take } from 'rxjs/operators';

@Component({
  imports: [PaModalModule, TranslatePipe, PaModalModule, PaButtonModule, BadgeComponent, PaIconModule],
  templateUrl: './unauthorized-feature-modal.component.html',
  styleUrl: './unauthorized-feature-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnauthorizedFeatureModalComponent {
  private sdk = inject(SDKService);
  featureList = [
    { name: 'llm', icon: 'settings' },
    { name: 'prompt', icon: 'prompt' },
    { name: 'summarization', icon: 'summary' },
    { name: 'task-automation', icon: 'submenu' },
    { name: 'activity-log', icon: 'activity-log' },
    { name: 'indexed-size', icon: 'database' },
  ];

  currentFeature: string;

  constructor(
    public modal: ModalRef<{ feature: string }>,
    private navigationService: NavigationService,
  ) {
    this.currentFeature = modal.config.data?.['feature'] || '';
  }

  goToUpgrade() {
    this.modal.close();
    this.sdk.currentAccount
      .pipe(
        take(1),
        map((account) => this.navigationService.getUpgradeUrl(account.slug)),
      )
      .subscribe((upgradePath) => this.navigationService.navigateExternal(upgradePath, { withFromApp: true }));
  }
}
