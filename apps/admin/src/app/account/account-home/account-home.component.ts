import { AsyncPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MetricsService } from '@flaps/common';
import { FeaturesService, NavigationService } from '@flaps/core';
import { ModalConfig, PaIconModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { IKnowledgeBoxItem, UsagePoint, UsageType } from '@nuclia/core';
import { SisModalService } from '@nuclia/sistema';
import { SDKService } from '@progress/pdp-app-core';
import {
  combineLatest,
  filter,
  forkJoin,
  map,
  ReplaySubject,
  shareReplay,
  Subject,
  switchMap,
  take,
  takeUntil,
} from 'rxjs';

import { InviteCollaboratorsModalComponent } from '../invite-collaborators-modal';
import { NucliaTokensComponent } from '../nuclia-tokens/nuclia-tokens.component';

@Component({
  selector: 'app-account-home',
  templateUrl: './account-home.component.html',
  styleUrls: ['./account-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NucliaTokensComponent, PaIconModule, AsyncPipe, DecimalPipe, TranslatePipe],
})
export class AccountHomeComponent implements OnInit, OnDestroy {
  private sdk = inject(SDKService);
  unsubscribeAll = new Subject<void>();
  account$ = this.metrics.account$;
  isTrial = this.features.isTrial;
  totalQueries = this.metrics.getUsageCount(UsageType.SEARCHES_PERFORMED);
  selectedPeriod = new ReplaySubject<{ start: Date; end: Date }>(1);
  inRaoApp = this.navigation.inRaoApp;

  kbs = this.sdk.kbList;
  usage?: { [key: string]: UsagePoint[] };
  tokensCount?: { [key: string]: number };

  constructor(
    private cdr: ChangeDetectorRef,
    private navigation: NavigationService,
    private metrics: MetricsService,
    private route: ActivatedRoute,
    private modal: SisModalService,
    private features: FeaturesService,
  ) {}

  ngOnInit() {
    this.route.queryParams
      .pipe(
        take(1),
        filter((params) => params['setup'] === 'invite-collaborators'),
        switchMap(() => this.route.params),
      )
      .subscribe((params) => {
        this.modal.openModal(
          InviteCollaboratorsModalComponent,
          new ModalConfig({ dismissable: false, data: { accountSlug: params['account'] } }),
        );
      });

    this.getUsageMap()
      .pipe(takeUntil(this.unsubscribeAll))
      .subscribe((usage) => {
        this.usage = usage;
        this.tokensCount = this.metrics.getTokensCountByKey(usage);
        this.cdr.markForCheck();
      });

    this.metrics.period.pipe(take(1)).subscribe((period) => {
      this.selectedPeriod.next(period);
    });
  }

  ngOnDestroy(): void {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  getUsageMap() {
    return combineLatest([this.account$, this.selectedPeriod, this.kbs]).pipe(
      switchMap(([account, period, kbs]) => {
        const requests = kbs
          .map((kb) =>
            this.sdk.nuclia.db
              .getUsage(account.id, period.start.toISOString(), period.end.toISOString(), kb.id)
              .pipe(map((usage) => ({ key: kb.id, usage }))),
          )
          .concat([
            this.sdk.nuclia.db
              .getUsage(account.id, period.start.toISOString(), period.end.toISOString())
              .pipe(map((usage) => ({ key: 'account', usage }))),
          ]);
        return forkJoin(requests);
      }),
      map((usage) =>
        usage.reduce(
          (acc, curr) => {
            acc[curr.key] = curr.usage;
            return acc;
          },
          {} as { [key: string]: UsagePoint[] },
        ),
      ),
      shareReplay(1),
    );
  }

  goToKb(account: string, kb: IKnowledgeBoxItem) {
    this.sdk.nuclia.options.zone = kb.zone;
    this.navigation.navigateExternal(this.navigation.getKbUrl(account, kb.slug || ''));
  }
}
