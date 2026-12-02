import { AsyncPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import {
  NavigationService,
  PENDING_RESOURCES_LIMIT,
  ResourceHandlingBannerComponent,
  SDKService,
  UploadEventService,
  UploadService,
} from '@flaps/core';
import { TranslatePipe } from '@ngx-translate/core';
import { InfoCardComponent, SisModalService } from '@nuclia/sistema';
import { HlmSidebarImports, HlmSidebarService } from '@progress/pdp-ui-spartan/sidebar';
import { combineLatest, map, startWith, take } from 'rxjs';
import { NavbarComponent } from '../../navbar/navbar.component';
import { SpartanNavbarComponent } from '../../navbar/spartan-navbar.component';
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
    SpartanNavbarComponent,
    UploadBarComponent,
    InfoCardComponent,
    RouterOutlet,
    AsyncPipe,
    DecimalPipe,
    TranslatePipe,
    ResourceHandlingBannerComponent,
    HlmSidebarImports,
  ],
})
export class DashboardLayoutComponent {
  private uploadService = inject(UploadService);
  private navigationService = inject(NavigationService);
  private layoutService = inject(DashboardLayoutService);
  private modalService = inject(SisModalService);
  private sdk = inject(SDKService);
  private uploadEventService = inject(UploadEventService);
  private sidebarService = inject(HlmSidebarService);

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
  inDashboard = this.navigationService.inDashboard;
  collapsedNav = computed(
    () =>
      this.layoutService.collapsedNav() ||
      (this.inDashboard && !this.sidebarService.isMobile() && !this.sidebarService.open()),
  );
  // Hidden in simple mode outside ARAG, or anywhere under /manage (account-management routes
  // are full-width).
  noNavBar = combineLatest([this.navigationService.contextBoxMode, this.navigationService.inArag()]).pipe(
    map(([simple, inArag]) => (simple && !inArag) || this.navigationService.inAdminApp),
  );
  private navHidden = toSignal(this.noNavBar, { initialValue: true });

  constructor() {
    effect(() => {
      this.layoutService.setSpartanSidebarVisible(this.inDashboard && !this.navHidden() && !this.collapsedNav());
    });
    inject(DestroyRef).onDestroy(() => this.layoutService.setSpartanSidebarVisible(false));

    this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
      if (account.can_manage_account && !account.eula_accepted) {
        this.modalService.openModal(EulaModalComponent, { data: { accountSlug: account.slug }, dismissable: false });
      }
    });
  }
}
