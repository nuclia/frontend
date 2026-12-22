import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NavigationService, ResourceHandlingBannerComponent, UploadEventService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { PaButtonModule, PaIconModule, PaTabsModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Job } from '@nuclia/core';
import { BackButtonComponent, SisModalService, SisToastService, StickyFooterComponent } from '@nuclia/sistema';
import {
  combineLatest,
  EMPTY,
  filter,
  forkJoin,
  map,
  Observable,
  of,
  shareReplay,
  Subject,
  switchMap,
  take,
  takeUntil,
  tap,
} from 'rxjs';
import { ConfigurationFormComponent } from '../configuration-form';
import { IConnector, ISyncEntity, LogEntity, LogSeverityLevel, SyncItem, SyncService } from '../logic';
import { getCloudSyncOptionsPayload, SyncOptions, SyncOptionsFormComponent } from '../sync-options-form';
import { SyncSettingsComponent } from './sync-settings';

@Component({
  selector: 'nsy-sync-details-page',
  imports: [
    CommonModule,
    BackButtonComponent,
    TranslatePipe,
    PaIconModule,
    PaButtonModule,
    PaButtonModule,
    PaTogglesModule,
    PaTabsModule,
    SyncSettingsComponent,
    RouterLink,
    StickyFooterComponent,
    ConfigurationFormComponent,
    SyncOptionsFormComponent,
    ResourceHandlingBannerComponent,
  ],
  templateUrl: './sync-details-page.component.html',
  styleUrl: './sync-details-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncDetailsPageComponent implements OnDestroy {
  private router = inject(Router);
  private currentRoute = inject(ActivatedRoute);
  private syncService = inject(SyncService);
  private toaster = inject(SisToastService);
  private sdk = inject(SDKService);
  private modalService = inject(SisModalService);
  private translate = inject(TranslateService);
  private uploadEventService = inject(UploadEventService);
  private navigationService = inject(NavigationService);

  private unsubscribeAll = new Subject<void>();
  private isDeleted = new Subject<void>();

  kbUrl = toSignal(this.navigationService.kbUrl, { initialValue: '' });
  syncStarted = toSignal(this.uploadEventService.processingStarted$, { initialValue: false });
  isOnboardingActive = toSignal(this.uploadEventService.onboardingActive$, { initialValue: false });

  kbId = this.sdk.currentKb.pipe(map((kb) => kb.id));
  syncId: Observable<string> = this.currentRoute.params.pipe(
    filter((params) => !!params['syncId']),
    map((params) => params['syncId']),
    tap((syncId) => this.syncService.setCurrentSyncId(syncId)),
  );

  sync: Observable<ISyncEntity> = this.syncService.cacheUpdated.pipe(
    switchMap(() => this.syncId),
    switchMap((syncId) => this.syncService.getSync(syncId)),
    takeUntil(this.isDeleted),
    shareReplay(1),
  );
  connectorDef = this.sync.pipe(
    map((sync) => this.syncService.connectors[sync.connectorId || sync.connector.name]?.definition || undefined),
  );
  connector: Observable<IConnector | undefined> = this.connectorDef.pipe(
    map((connectorDef) => (connectorDef ? this.syncService.getConnector(connectorDef.id, '') : undefined)),
  );
  activityLogs: Observable<LogEntity[]> = this.syncId.pipe(switchMap((syncId) => this.syncService.getLogs(syncId)));
  activityLogsCloud: Observable<LogEntity[]> = this.syncService.syncJobs.pipe(
    map((jobs) => this.getLogEntitiesFromJobs(jobs)),
  );

  editMode: Observable<boolean> = this.currentRoute.url.pipe(
    map((fragments) => fragments.length > 1 && fragments[1].path === 'edit'),
  );
  validForm = false;
  updatedConfig?: ISyncEntity;
  updatedSelection?: SyncItem[];
  cloudOptions?: SyncOptions;
  isSyncing: Observable<boolean> = combineLatest([this.syncId, this.syncService.isSyncing]).pipe(
    map(([syncId, isSyncing]) => isSyncing[syncId] || false),
  );
  isSyncingCloud = this.syncService.syncJobs.pipe(map((jobs) => ['in_progress', 'pending'].includes(jobs[0]?.status)));

  constructor() {
    this.sync
      .pipe(
        take(1),
        switchMap((sync) => (sync.isCloud ? this.syncService.updateSyncJobs(sync.id) : of(false))),
      )
      .subscribe();
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
    this.isDeleted.next();
    this.isDeleted.complete();
  }

  toggleSync(active: boolean) {
    this.syncId
      .pipe(
        take(1),
        switchMap((syncId) => this.syncService.updateSync(syncId, { disabled: !active })),
      )
      .subscribe({
        error: () =>
          this.toaster.error(active ? 'sync.details.toast.activating-failed' : 'sync.details.toast.disabling-failed'),
      });
  }

  triggerSync() {
    forkJoin([this.sync.pipe(take(1)), this.connector.pipe(take(1))])
      .pipe(
        switchMap(([sync, connector]) =>
          connector?.canSyncLastChanges
            ? this.modalService
                .openConfirm({
                  title: this.translate.instant('sync.details.modal.title'),
                  description: 'sync.details.modal.description',
                  confirmLabel: 'sync.details.modal.sync-new',
                  cancelLabel: 'sync.details.modal.re-sync-all',
                })
                .onClose.pipe(switchMap((syncNew: boolean) => this.syncService.triggerSync(sync.id, !syncNew)))
            : this.syncService.triggerSync(sync.id, true),
        ),
      )
      .subscribe({
        next: () => {
          this.toaster.success('sync.details.toast.triggering-sync-success');
          this.uploadEventService.notifyProcessingStarted();
        },
        error: () => this.toaster.error('sync.details.toast.triggering-sync-failed'),
      });
  }

  deleteSync() {
    this.sync
      .pipe(
        switchMap((sync) =>
          this.modalService
            .openConfirm({
              title: this.translate.instant('sync.confirm.deletion.title', { title: sync.title }),
              description: 'sync.confirm.deletion.description',
              isDestructive: true,
              confirmLabel: 'generic.delete',
            })
            .onClose.pipe(
              filter((confirmed) => !!confirmed),
              tap(() => this.isDeleted.next()),
              switchMap(() => this.syncService.deleteSync(sync.id)),
            ),
        ),
      )
      .subscribe({
        next: () => this.router.navigate(['..'], { relativeTo: this.currentRoute }),
        error: () => this.toaster.error('sync.details.toast.deletion-failed'),
      });
  }

  updateConfiguration(syncEntity: ISyncEntity) {
    this.updatedConfig = syncEntity;
  }

  updateSelection(newSelection: SyncItem[]) {
    this.updatedSelection = newSelection;
  }

  updateCloudOptions(options: SyncOptions) {
    this.cloudOptions = options;
  }

  saveChanges() {
    forkJoin([this.sync.pipe(take(1)), this.syncId.pipe(take(1))])
      .pipe(
        takeUntil(this.unsubscribeAll),
        switchMap(([sync, syncId]) => {
          if (sync.isCloud) {
            const updates: Partial<ISyncEntity> = {
              ...(this.updatedConfig?.title ? { title: this.updatedConfig.title } : {}),
              ...getCloudSyncOptionsPayload(this.cloudOptions),
            };
            return this.syncService.updateCloudSync(syncId, updates, sync);
          }
          if (!this.updatedConfig && !this.updatedSelection) {
            return EMPTY;
          }
          const updatedSync: Partial<ISyncEntity> = { ...this.updatedConfig };
          if (this.updatedSelection) updatedSync.foldersToSync = this.updatedSelection;
          return this.syncService.updateSync(syncId, updatedSync);
        }),
      )
      .subscribe({
        next: () => {
          this.toaster.success('sync.details.toast.modification-success');
          this.router.navigate(['..'], { relativeTo: this.currentRoute });
        },
        error: () => this.toaster.error('sync.details.toast.modification-failed'),
      });
  }

  updateFolders(selection: SyncItem[]) {
    this.syncId
      .pipe(
        take(1),
        switchMap((syncId) => this.syncService.updateSync(syncId, { foldersToSync: selection })),
      )
      .subscribe({
        error: () => this.toaster.error('sync.details.toast.modification-failed'),
      });
  }

  getLogEntitiesFromJobs(jobs: Job[]) {
    return jobs.reduce((acc, curr) => {
      let message: string;
      if (['pending', 'in_progress'].includes(curr.status)) {
        message = 'Checking for changes...';
      } else if (curr.status === 'completed') {
        message = 'Synchronization complete';
      } else {
        message = 'Synchronization with errors';
      }
      acc = acc.concat([
        {
          level: curr.status === 'failed' ? LogSeverityLevel.medium : LogSeverityLevel.low,
          message,
          createdAt: curr.created_at,
          origin: '',
          action: '',
          payload: { id: curr.id, status: curr.status },
        },
      ]);
      return acc;
    }, [] as LogEntity[]);
  }
}
