import { AsyncPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnDestroy } from '@angular/core';
import { UserService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  PaButtonModule,
  PaExpanderModule,
  PaIconModule,
  PaTabsModule,
  PaTooltipModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EventType } from '@nuclia/core';
import { InfoCardComponent, SisToastService, SpinnerComponent } from '@nuclia/sistema';
import {
  concatMap,
  filter,
  from,
  map,
  mergeMap,
  Observable,
  of,
  repeat,
  shareReplay,
  Subject,
  switchMap,
  take,
  takeUntil,
  tap,
} from 'rxjs';
import { ActivityService } from './activity.service';
import { ActivityLogTableComponent } from './log-table.component';
import { LogEntry } from './log.models';

type ActivityTab = EventType;
type ActivityDownload = {
  [key: string]: {
    status: 'pending' | 'completed';
    requestId?: string;
    url?: string;
    rows?: LogEntry[];
    fromCache: boolean;
  };
};

const baseColumns = ['id', 'date', 'user_id', 'client_type', 'nuclia_tokens', 'token_details'];
const resourceColumns = [...baseColumns, 'resource_id'];
const searchColumns = [
  ...baseColumns,
  'question',
  'resources_count',
  'filter',
  'retrieval_rephrased_question',
  'vectorset',
];
const chatColumns = [
  ...searchColumns,
  'rephrased_question',
  'answer',
  'feedback_good',
  'feedback_comment',
  'feedback',
  'model',
  'rag_strategies_names',
  'status',
  'remi_scores',
];

@Component({
  selector: 'app-activity-download',
  templateUrl: './activity-download.component.html',
  styleUrls: ['./activity-download.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PaTabsModule,
    PaExpanderModule,
    PaIconModule,
    PaButtonModule,
    PaTooltipModule,
    SpinnerComponent,
    InfoCardComponent,
    ActivityLogTableComponent,
    AsyncPipe,
    DatePipe,
    TranslatePipe,
  ],
})
export class ActivityDownloadComponent implements OnDestroy {
  private sdk = inject(SDKService);
  unsubscribeAll = new Subject<void>();
  activityTabs: ActivityTab[] = [
    EventType.PROCESSED,
    EventType.NEW,
    EventType.MODIFIED,
    EventType.ASK,
    EventType.SEARCH,
  ];
  downloads: ActivityDownload = {};
  watchList = new Subject<{ key: string; requestId: string }>();
  email = this.user.userPrefs.pipe(map((user) => user?.email || ''));
  selectedActivityTab: ActivityTab = this.activityTabs[0];
  migrationgDate = new Date(Date.UTC(2024, 9, 1));
  askActivityTab = EventType.ASK;
  searchActivityTab = EventType.SEARCH;
  visibleTables: { [key: string]: boolean } = {};

  activity = this.activityTabs.reduce(
    (acc, tab) => {
      acc[tab] = this.sdk.currentKb.pipe(
        take(1),
        switchMap((kb) => kb.activityMonitor.getMonthsWithActivity(tab).pipe(map((res) => res.downloads))),
        map((res) =>
          res.sort((a, b) => a.localeCompare(b) * -1).map((month) => ({ month, date: this.parseDate(month) })),
        ),
        shareReplay(1),
      );

      return acc;
    },
    {} as { [key in ActivityTab]: Observable<{ month: string; date: Date }[]> },
  );

  constructor(
    private user: UserService,
    private cdr: ChangeDetectorRef,
    private toaster: SisToastService,
    private translate: TranslateService,
    private activityService: ActivityService,
  ) {
    this.getStoredActivity().subscribe((activity) => {
      this.downloads = activity;
    });
    this.watchList
      .pipe(
        mergeMap(({ key, requestId }) =>
          this.sdk.currentKb.pipe(
            concatMap((kb) =>
              of(null).pipe(
                repeat({ delay: 5000 }),
                takeUntil(this.unsubscribeAll),
                switchMap(() => kb.activityMonitor.getDownloadStatus(requestId)),
                filter((data) => {
                  if (data.download_url) {
                    this.downloads[key].status = 'completed';
                    this.downloads[key].url = data.download_url;
                    this.cdr?.markForCheck();
                    return true;
                  }
                  return false;
                }),
                take(1),
                concatMap(() => {
                  const url = this.downloads[key].url;
                  if (url) {
                    return from(fetch(url).then((res) => res.text()));
                  } else {
                    return of(null);
                  }
                }),
                tap((ndjson) => {
                  this.activityService.storeActivity(kb.id, key, ndjson || '');
                  if (ndjson) {
                    this.downloads[key].rows = this.parseNdjson(ndjson);
                    this.cdr?.markForCheck();
                  }
                }),
              ),
            ),
          ),
        ),
      )
      .subscribe();
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  download(eventType: EventType, month: string) {
    this.sdk.currentKb
      .pipe(
        switchMap((kb) =>
          kb.activityMonitor
            .createActivityLogDownload(
              eventType,
              {
                year_month: month,
                filters: {},
                notify_via_email: true,
                show: 'all',
              },
              'application/x-ndjson',
            )
            .pipe(
              tap((res) => {
                const key = `${eventType}-${month}`;
                this.downloads[key] = { status: 'pending', requestId: res.request_id, fromCache: false };
                this.watchList.next({ key: key, requestId: res.request_id });
                this.cdr?.markForCheck();
              }),
            ),
        ),
        switchMap(() => this.email),
        take(1),
      )
      .subscribe((email) => {
        this.toaster.success(this.translate.instant('activity.email-sent', { email }));
      });
  }

  selectActivityTab(tab: ActivityTab) {
    this.selectedActivityTab = tab;
    this.visibleTables = {};
    this.cdr?.markForCheck();
  }

  parseDate(value: string) {
    const [year, month] = value.split('-');
    return new Date(Number.parseInt(year), Number.parseInt(month) - 1, 2);
  }

  parseNdjson(ndjson: string) {
    return ndjson
      .split('\n')
      .filter((s) => !!s)
      .map((row) => new LogEntry(row))
      .reverse();
  }

  getStoredActivity() {
    return this.sdk.currentKb.pipe(
      take(1),
      map((kb) => {
        const cache = this.activityService.getStoredActivity();
        return cache[kb.id]
          ? Object.entries(cache[kb.id]).reduce((acc, [event, value]) => {
              acc[event] = {
                status: 'completed',
                fromCache: true,
                rows: this.parseNdjson(value.data),
              };
              return acc;
            }, {} as ActivityDownload)
          : {};
      }),
    );
  }
}
