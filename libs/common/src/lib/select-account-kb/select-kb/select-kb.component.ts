import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { FeaturesService, NavigationService, SelectAccountKbService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaIconModule, PaTooltipModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { IKnowledgeBoxItem, IRetrievalAgentItem } from '@nuclia/core';
import { BackButtonComponent, ButtonMiniComponent, SisModalService } from '@nuclia/sistema';
import { combineLatest, filter, forkJoin, Observable, shareReplay, Subject, switchMap, take } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
  selector: 'app-select-kb',
  templateUrl: './select-kb.component.html',
  styleUrls: ['./select-kb.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackButtonComponent,
    ButtonMiniComponent,
    PaTooltipModule,
    PaButtonModule,
    PaIconModule,
    AsyncPipe,
    TranslatePipe,
  ],
})
export class SelectKbComponent implements OnDestroy {
  private sdk = inject(SDKService);
  unsubscribeAll = new Subject<void>();

  kbs: Observable<IKnowledgeBoxItem[] | null> = this.sdk.kbList.pipe(shareReplay());
  arags: Observable<IRetrievalAgentItem[] | null> = this.sdk.aragList.pipe(shareReplay());
  hasSeveralAccounts: Observable<boolean> = this.selectService.accounts.pipe(
    map((accounts) => !!accounts && accounts.length > 1),
  );

  account = this.sdk.currentAccount;
  canManage = this.features.isAccountManager;
  private _canAddKb = this.account.pipe(
    map(
      (account) =>
        account.can_manage_account && (account.max_kbs > (account.current_kbs || 0) || account.max_kbs === -1),
    ),
  );
  canAddKb = this._canAddKb;

  isRetrievalAgentEnabled = this.features.unstable.retrievalAgents;
  canAddArag: Observable<boolean> = combineLatest([this.isRetrievalAgentEnabled, this._canAddKb]).pipe(
    map(([aragEnabled, canAddKb]) => aragEnabled && canAddKb),
  );
  inRaoApp = this.navigation.inRaoApp;

  constructor(
    private navigation: NavigationService,
    private selectService: SelectAccountKbService,
    private router: Router,
    private modalService: SisModalService,
    private features: FeaturesService,
  ) {}

  createKb() {
    this.account
      .pipe(take(1))
      .subscribe((account) =>
        this.navigation.navigateExternal(this.navigation.getKbCreationUrl(account.slug), { withFromApp: true }),
      );
  }
  createArag() {
    this.account.pipe(take(1)).subscribe((account) =>
      this.navigation.navigateExternal(this.navigation.getAragCreationUrl(account.slug), {
        queryParams: { create: 'true' },
        withFromApp: true,
      }),
    );
  }

  goToAccountManage() {
    this.account
      .pipe(take(1))
      .subscribe((account) =>
        this.navigation.navigateExternal(this.navigation.getAccountManageUrl(account.slug), { withFromApp: true }),
      );
  }

  goToKb(kb: IKnowledgeBoxItem) {
    if (kb.slug && kb.role_on_kb) {
      const kbSlug = kb.slug;
      this.sdk.nuclia.options.knowledgeBox = kb.id;
      this.sdk.nuclia.options.zone = kb.zone;
      forkJoin([this.sdk.nuclia.rest.getZones(), this.account.pipe(take(1))]).subscribe(([zones, account]) =>
        this.router.navigate([this.navigation.getKbUrl(account.slug, kbSlug)]),
      );
    }
  }

  goToArag(arag: IRetrievalAgentItem) {
    if (arag.slug && arag.role_on_kb) {
      const raSlug = arag.slug;
      this.sdk.nuclia.options.knowledgeBox = arag.id;

      this.sdk.nuclia.options.zone = arag.zone;
      forkJoin([this.sdk.nuclia.rest.getZones(), this.account.pipe(take(1))]).subscribe(([, account]) =>
        this.router.navigate([this.navigation.getRetrievalAgentUrl(account.slug, raSlug)]),
      );
    }
  }

  deleteKb(event: MouseEvent, kbId: string, zone: string, title?: string) {
    event.stopPropagation();
    this.modalService
      .openConfirm({
        title: 'stash.delete.delete',
        description: `${title || ''} (${kbId})`,
        confirmLabel: 'generic.delete',
        isDestructive: true,
      })
      .onClose.pipe(
        filter((yes) => !!yes),
        switchMap(() => this.account),
        switchMap((account) => this.sdk.nuclia.db.getKnowledgeBox(account.id, kbId, zone)),
        switchMap((kb) => kb.delete()),
      )
      .subscribe(() => this.sdk.refreshKbList());
  }

  ngOnDestroy(): void {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  logout() {
    this.sdk.nuclia.auth.logout();
  }
}
