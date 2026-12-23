import { AsyncPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import {
  NavigationService,
  PENDING_RESOURCES_LIMIT,
  ResourceHandlingBannerComponent,
  SentryService,
  UploadEventService,
  UploadService,
} from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { TranslatePipe } from '@ngx-translate/core';
import { InfoCardComponent, SisModalService } from '@nuclia/sistema';
import { combineLatest, map, startWith, take } from 'rxjs';
import { NavbarComponent } from '../../navbar/navbar.component';
import { EulaModalComponent } from '../../onboarding/eula-modal/eula-modal.component';
import { UploadBarComponent } from '../../upload/upload-bar/upload-bar.component';
import { DashboardLayoutService } from './dashboard-layout.service';

@Component({
  selector: 'stf-dashboard-layout',
  templateUrl: './dashboard-layout.component.html',
  styleUrls: ['./dashboard-layout.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NavbarComponent,
    UploadBarComponent,
    InfoCardComponent,
    RouterOutlet,
    AsyncPipe,
    DecimalPipe,
    TranslatePipe,
    ResourceHandlingBannerComponent,
  ],
})
export class DashboardLayoutComponent {
  private uploadService = inject(UploadService);
  private navigationService = inject(NavigationService);
  private layoutService = inject(DashboardLayoutService);
  private modalService = inject(SisModalService);
  private sdk = inject(SDKService);
  private uploadEventService = inject(UploadEventService);
  private sentryService = inject(SentryService);

  showProgress = combineLatest([this.uploadService.progress, this.uploadService.barDisabled]).pipe(
    map(([progress, disabled]) => !progress.completed && !disabled),
  );
  pendingResourceslimit = PENDING_RESOURCES_LIMIT;
  showLimit = this.uploadService.pendingResourcesLimitExceeded;
  showStatusBar = combineLatest([this.showLimit.pipe(startWith(false)), this.showProgress.pipe(startWith(false))]).pipe(
    map(([showLimit, showProgress]) => showLimit || showProgress),
  );
  kbUrl = this.navigationService.kbUrl;
  // The KB home page already shows its own step-aware "processing" message
  // (`KbOnboardingHeaderComponent`), so the global banner would be redundant there.
  showOnboardingBanner = combineLatest([
    this.uploadEventService.showOnboardingBanner$,
    this.navigationService.isOnKbHome$,
  ]).pipe(map(([show, isOnKbHome]) => show && !isOnKbHome));
  collapsedNav = this.layoutService.collapsedNav;
  // Hidden in simple mode outside ARAG, or anywhere under /manage (account-management routes
  // are full-width).
  noNavBar = combineLatest([this.navigationService.contextBoxMode, this.navigationService.inArag()]).pipe(
    map(([simple, inArag]) => (simple && !inArag) || this.navigationService.inAdminApp),
  );

  constructor() {
    this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
      if (account.can_manage_account && !account.eula_accepted) {
        this.modalService.openModal(EulaModalComponent, { data: { accountSlug: account.slug }, dismissable: false });
      }
    });
    if (
      this.navigationService.inAdminApp &&
      this.sentryService.canManageTracking() &&
      !this.sentryService.isSentryTrackingDefined()
    ) {
      this.modalService
        .openConfirm({
          title: 'profile.tracking-modal.title',
          description: 'profile.tracking-modal.description',
          confirmLabel: 'profile.tracking-modal.enable',
          cancelLabel: 'generic.cancel',
        })
        .onClose.subscribe((result) => {
          this.sentryService.setSentryTracking(!!result);
        });
    }
  }
}
