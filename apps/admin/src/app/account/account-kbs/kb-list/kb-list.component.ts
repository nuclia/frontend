import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FeaturesService, NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaTooltipModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Account, IKnowledgeBoxItem, WritableKnowledgeBox } from '@nuclia/core';
import { SisModalService, SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { Subject } from 'rxjs';
import { filter, switchMap, take, takeUntil } from 'rxjs/operators';
import { UsersDialogComponent } from '../users-dialog/users-dialog.component';

@Component({
  selector: 'app-kb-list',
  imports: [CommonModule, SpinnerComponent, PaButtonModule, TranslatePipe, PaTooltipModule, RouterLink],
  templateUrl: './kb-list.component.html',
  styleUrl: './kb-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KbListComponent implements OnInit, OnDestroy {
  private sdk = inject(SDKService);
  isLoading = false;
  account?: Account;
  knowledgeBoxes: IKnowledgeBoxItem[] | undefined;
  maxKnowledgeBoxes = 1;
  canAddKb = this.features.isAccountManager;
  contextBoxMode = this.navigation.contextBoxMode;
  unsubscribeAll = new Subject<void>();

  constructor(
    private translate: TranslateService,
    protected navigation: NavigationService,
    private cdr: ChangeDetectorRef,
    private toaster: SisToastService,
    private modalService: SisModalService,
    private features: FeaturesService,
  ) {}

  ngOnInit(): void {
    this.sdk.currentAccount
      .pipe(take(1))
      .pipe(
        switchMap((account) => {
          this.account = account;
          this.maxKnowledgeBoxes = account.max_kbs;
          return this.sdk.kbList;
        }),
      )
      .subscribe((kbs) => {
        this.knowledgeBoxes = kbs;
        this.cdr?.markForCheck();
      });
    // TODO: if no kbs, we should display to the default Empty page
  }

  manageKb(kb: IKnowledgeBoxItem): void {
    this.sdk.nuclia.options.zone = kb.zone;
    this.navigation.navigateExternal(this.navigation.getKbManageUrl(this.account?.slug || '', kb.slug || ''));
  }

  manageKbUsers(kb: IKnowledgeBoxItem): void {
    this.sdk.nuclia.options.zone = kb.zone;
    if (kb.role_on_kb) {
      this.navigation.navigateExternal(this.navigation.getKbUsersUrl(this.account!.slug, kb.slug!));
    } else {
      this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
        const data = { kb: new WritableKnowledgeBox(this.sdk.nuclia, account.id, kb) };
        this.modalService.openModal(UsersDialogComponent, { dismissable: true, data });
      });
    }
  }

  goToKb(kb: IKnowledgeBoxItem) {
    this.sdk.nuclia.options.zone = kb.zone;
    this.navigation.navigateExternal(this.navigation.getKbUrl(this.account?.slug || '', kb.slug || ''));
  }

  deleteKb(kb: IKnowledgeBoxItem) {
    this.translate
      .get('stash.delete.warning', { kb: kb.title })
      .pipe(
        switchMap(
          (message) =>
            this.modalService.openConfirm({
              title: 'stash.delete.delete',
              description: message,
              isDestructive: true,
            }).onClose,
        ),
        filter((confirm) => !!confirm),
        switchMap(() => {
          this.setLoading(true);
          this.sdk.nuclia.options.zone = kb.zone;
          return new WritableKnowledgeBox(this.sdk.nuclia, this.account!.slug, kb).delete();
        }),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe({
        next: () => {
          this.setLoading(false);
          this.sdk.refreshKbList();
        },
        error: () => {
          this.setLoading(false);
          this.toaster.error('stash.delete.error');
        },
      });
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  private setLoading(isLoading: boolean): void {
    this.isLoading = isLoading;
    this.cdr?.markForCheck();
  }
}
