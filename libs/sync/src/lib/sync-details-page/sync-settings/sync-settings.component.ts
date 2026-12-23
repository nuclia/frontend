import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ColoredLabel, LabelsService, ParametersTableComponent } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  ModalConfig,
  ModalService,
  PaButtonModule,
  PaDateTimeModule,
  PaIconModule,
  PaTableModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { LabelSets } from '@nuclia/core';
import { SisLabelModule, TwoColumnsConfigurationItemComponent } from '@nuclia/sistema';
import { filter, map, switchMap, take } from 'rxjs';
import { IConnector, ISyncEntity, LogEntity, SyncService } from '../../logic';
import { LogsModalComponent } from './logs-modal/logs-modal.component';

@Component({
  selector: 'nsy-sync-settings',
  imports: [
    CommonModule,
    TwoColumnsConfigurationItemComponent,
    TranslatePipe,
    SisLabelModule,
    PaButtonModule,
    PaDateTimeModule,
    PaTableModule,
    PaDateTimeModule,
    PaIconModule,
    ParametersTableComponent,
  ],
  templateUrl: './sync-settings.component.html',
  styleUrl: './sync-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncSettingsComponent implements AfterViewInit, OnInit {
  private labelService = inject(LabelsService);
  private cdr = inject(ChangeDetectorRef);
  private currentRoute = inject(ActivatedRoute);
  private sdk = inject(SDKService);
  private modalService = inject(ModalService);
  private syncService = inject(SyncService);

  sync = input.required<ISyncEntity>();
  connector = input.required<IConnector | null | undefined>();
  logs = input<LogEntity[], LogEntity[] | null | undefined>([], {
    transform: (value) => value || [],
  });
  parameters = computed(
    () =>
      this.connector()?.mapParametersToFormValues?.(this.sync().connector.parameters) ||
      this.sync().connector.parameters,
  );

  @ViewChild('activitySection') activitySection?: ElementRef;

  labelSets: LabelSets = {};
  coloredLabels: ColoredLabel[] = [];
  extractStrategy = '';

  hasMoreJobs = this.syncService.hasMoreJobs;
  loadingJobs = false;

  ngAfterViewInit() {
    this.currentRoute.queryParams
      .pipe(
        filter((params) => params['section']),
        map((params) => params['section']),
        take(1),
      )
      .subscribe({
        next: (section: string) => {
          setTimeout(() => {
            if (section === 'activity' && this.activitySection) {
              this.activitySection.nativeElement.scrollIntoView({
                behavior: 'smooth',
              });
            }
          }, 300);
        },
      });
  }

  ngOnInit() {
    this.labelService.resourceLabelSets
      .pipe(
        take(1),
        filter((labelSets) => !!labelSets),
        map((labelSets) => labelSets as LabelSets),
      )
      .subscribe((labelSets) => {
        this.labelSets = labelSets;
        this.coloredLabels =
          this.sync().labels?.map((label) => ({ ...label, color: this.labelSets[label.labelset]?.color })) || [];
        this.cdr.detectChanges();
      });
    const extract_strategy = this.sync().extract_strategy;
    if (extract_strategy) {
      this.sdk.currentKb
        .pipe(
          take(1),
          switchMap((kb) => kb.getExtractStrategies()),
        )
        .subscribe((strategies) => {
          this.extractStrategy = strategies[extract_strategy]?.name || '';
          this.cdr.markForCheck();
        });
    }
  }

  loadMore() {
    this.loadingJobs = true;
    this.cdr.markForCheck();
    this.syncService.updateSyncJobs(this.sync().id, true).subscribe(() => {
      this.loadingJobs = false;
      this.cdr.markForCheck();
    });
  }

  showLogs(log: LogEntity) {
    this.modalService.openModal(LogsModalComponent, new ModalConfig({ data: log }));
  }
}
