import { AsyncPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  OnDestroy,
  TemplateRef,
  ViewChild,
} from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { FeaturesService, LabelModule, ResourceListService, SearchModes, UploadService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  ControlModel,
  DropdownComponent,
  OptionModel,
  PaButtonModule,
  PaChipsModule,
  PaDatePickerModule,
  PaDropdownModule,
  PaPopupModule,
  PaTogglesModule,
  PaTooltipModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Classification,
  getFilterFromDate,
  getFilterFromLabel,
  getFilterFromLabelSet,
  getFilterFromVisibility,
  getLabelFromFilter,
  getLabelSetFromFilter,
  LabelSets,
  MIME_FACETS,
  RESOURCE_STATUS,
  Search,
  trimLabelSets,
} from '@nuclia/core';
import {
  DropdownButtonComponent,
  NsiSkeletonComponent,
  SisSearchInputComponent,
  SisToastService,
  SpinnerComponent,
} from '@nuclia/sistema';
import { endOfDay } from 'date-fns';
import { distinctUntilChanged, filter, forkJoin, Observable, of, Subject, take } from 'rxjs';
import { finalize, map, switchMap, takeUntil } from 'rxjs/operators';
import { DataPageStatusService } from '../../data/data-page/data-page-status.service';
import { ResourceCacheService } from '../resource-cache.service';
import { Filters, formatFiltersFromFacets } from '../resource-filters.utils';
import { UploadButtonComponent } from '../upload-button/upload-button.component';
import { ErrorResourcesTableComponent } from './error-resources-table/error-resources-table.component';
import { PendingResourcesTableComponent } from './pending-resources-table/pending-resources-table.component';
import { PinnedHeaderHeightDirective } from './pinned-header-height.directive';
import { ProcessedResourcesTableComponent } from './processed-resources-table/processed-resources-table.component';
import { ResourcesTableComponent } from './resources-table/resources-table.component';

@Component({
  selector: 'stf-resource-list',
  templateUrl: './resource-list.component.html',
  styleUrls: ['./resource-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NsiSkeletonComponent,
    SpinnerComponent,
    UploadButtonComponent,
    DropdownButtonComponent,
    PaDropdownModule,
    PaTooltipModule,
    PaTogglesModule,
    LabelModule,
    PaPopupModule,
    FormsModule,
    ReactiveFormsModule,
    PaDatePickerModule,
    PaButtonModule,
    SisSearchInputComponent,
    PaChipsModule,
    PinnedHeaderHeightDirective,
    ResourcesTableComponent,
    ProcessedResourcesTableComponent,
    PendingResourcesTableComponent,
    ErrorResourcesTableComponent,
    AsyncPipe,
    NgTemplateOutlet,
    DatePipe,
    TranslatePipe,
  ],
})
export class ResourceListComponent implements OnDestroy {
  private sdk = inject(SDKService);
  protected readonly pageStatus = inject(DataPageStatusService, { optional: true });
  @ViewChild('statusFilters')
  set statusFilters(template: TemplateRef<unknown> | undefined) {
    this.pageStatus?.template.set(template || null);
  }
  @ViewChild('dateFilters') dateDropdown?: DropdownComponent;

  unsubscribeAll = new Subject<void>();

  private resourceCacheService = inject(ResourceCacheService);
  private toaster = inject(SisToastService);

  statusCount = this.uploadService.statusCount;
  uploadInProgress = this.uploadService.uploadInProgress;
  currentKb = this.sdk.currentKb;
  isAdminOrContrib = this.features.isKbAdminOrContrib;
  query = this.resourceListService.query;
  emptyKb = this.resourceListService.totalKbResources.pipe(map((total) => total === 0));
  ready = this.resourceListService.ready;
  loading = this.resourceListService.loading;
  hiddenResourcesEnabled = this.resourceListService.hiddenResourcesEnabled;

  labelSets = this.resourceListService.labelSets;
  hasLabels = this.resourceListService.hasLabels;
  isFiltering = this.resourceListService.filters.pipe(map((filters) => filters.length > 0));
  showClearButton = this.resourceListService.filters.pipe(map((filters) => filters.length > 2));
  status = this.route.params.pipe(map((params) => this.getStatusFromParam(params['status'] || '')));
  filterOptions: Filters = { classification: [], labelsets: [], mainTypes: [], creation: {}, hidden: undefined };
  andLogicForLabels = false;
  displayedLabelSets: LabelSets = {};
  searchModes = [
    new ControlModel({ id: 'title', value: 'title', label: 'stash.search-modes.title' }),
    new ControlModel({ id: 'startswith', value: 'startswith', label: 'stash.search-modes.startswith' }),
    new ControlModel({ id: 'uid', value: 'uid', label: 'stash.search-modes.uid' }),
    new ControlModel({ id: 'slug', value: 'slug', label: 'stash.search-modes.slug' }),
  ];
  searchMode: SearchModes = 'title';

  dateForm = new FormGroup({
    start: new FormControl<string>(''),
    end: new FormControl<string>(''),
  });

  get isMainView(): boolean {
    return !this.resourceListService.status;
  }
  get isProcessedView(): boolean {
    return this.resourceListService.status === 'PROCESSED';
  }
  get isPendingView(): boolean {
    return this.resourceListService.status === 'PENDING';
  }
  get isErrorView(): boolean {
    return this.resourceListService.status === 'ERROR';
  }

  downloading = false;

  downloadList() {
    if (this.downloading) {
      return;
    }
    this.downloading = true;
    this.resourceListService
      .downloadResources(this.isErrorView ? RESOURCE_STATUS.ERROR : undefined)
      .pipe(
        takeUntil(this.unsubscribeAll),
        finalize(() => {
          this.downloading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        error: () => this.toaster.error('generic.error.oops'),
      });
  }

  constructor(
    private uploadService: UploadService,
    private resourceListService: ResourceListService,
    private features: FeaturesService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {
    this.status.pipe(distinctUntilChanged(), takeUntil(this.unsubscribeAll)).subscribe((status) => {
      this.resourceListService.clear();
      this.resourceListService.setStatus(status);
    });
    this.uploadService.refreshNeeded
      .pipe(
        switchMap(() =>
          this.resourceListService.loadResources(true, false).pipe(
            switchMap(() => {
              if (this.isMainView || this.isProcessedView) {
                return this.loadFilters();
              }
              return of(null);
            }),
          ),
        ),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe();

    this.resourceCacheService.resourceDeleted$
      .pipe(
        switchMap(() => {
          if (this.isMainView || this.isProcessedView) {
            return this.loadFilters();
          }
          return of(null);
        }),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe();

    this.ready
      .pipe(
        distinctUntilChanged(),
        filter((ready) => ready),
        switchMap(() => {
          if (this.isMainView || this.isProcessedView) {
            return this.loadFilters();
          } else {
            this.filterOptions = { classification: [], labelsets: [], mainTypes: [], creation: {}, hidden: undefined };
            this.cdr.markForCheck();
            return of(null);
          }
        }),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe();
  }

  ngOnDestroy() {
    this.pageStatus?.template.set(null);
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  onQueryChange(query: string) {
    this.resourceListService.setQuery(query);
    // Reset resource list when query is empty (without forcing user to hit enter)
    if (!query) {
      this.search();
    }
  }

  goToView(path: '' | 'processed' | 'pending' | 'error') {
    this.router.navigate([`../${path}`], { relativeTo: this.route });
  }

  search() {
    this.resourceListService.search();
  }

  refresh() {
    this.resourceListService
      .loadResources(true, true)
      .pipe(
        switchMap(() => {
          if (this.isMainView || this.isProcessedView) {
            return this.loadFilters();
          }
          return of(null);
        }),
      )
      .subscribe();
  }

  onSelectFilter(option: OptionModel, event: MouseEvent | KeyboardEvent) {
    if ((event.target as HTMLElement).tagName === 'LI') {
      option.selected = !option.selected;
      this.onToggleFilter();
    }
  }

  updateClassifications(selection: Classification[]) {
    const filters = new Set(selection.map((label) => getFilterFromLabel(label).toLocaleLowerCase()));
    this.filterOptions.classification.forEach((option) => {
      option.selected = filters.has(option.id.toLocaleLowerCase());
    });
    this.cdr.markForCheck();
    this.onToggleFilter();
  }

  updateLabelsets(selection: string[]) {
    const filters = new Set(selection.map((label) => getFilterFromLabelSet(label).toLocaleLowerCase()));
    this.filterOptions.labelsets.forEach((option) => {
      option.selected = filters.has(option.id.toLocaleLowerCase());
    });
    this.cdr.markForCheck();
    this.onToggleFilter();
  }

  applyDates() {
    this.dateDropdown?.close();
    const start = this.dateForm.value.start;
    const end = this.dateForm.value.end ? endOfDay(new Date(this.dateForm.value.end)).toISOString() : undefined;
    this.filterOptions.creation = {
      start: start ? { filter: getFilterFromDate(start, 'start'), date: start } : undefined,
      end: end ? { filter: getFilterFromDate(end, 'end'), date: end } : undefined,
    };
    this.onToggleFilter();
  }

  clearDate(type: 'start' | 'end') {
    this.dateForm.controls[type].setValue('');
    this.filterOptions.creation[type] = undefined;
    this.onToggleFilter();
  }

  onHiddenChange(hidden: boolean) {
    this.filterOptions.hidden = this.filterOptions.hidden === hidden ? undefined : hidden;
    this.onToggleFilter();
  }

  clearHidden() {
    this.filterOptions.hidden = undefined;
    this.onToggleFilter();
  }

  updateLabelsLogic(value: boolean) {
    this.andLogicForLabels = value;
    this.onToggleFilter();
  }

  clearFilter(option: OptionModel) {
    option.selected = !option.selected;
    this.onToggleFilter();
  }

  onToggleFilter() {
    const filters = this.selectedFilters;
    if (filters.length > 0) {
      const queryParams: Params = { filters };
      if (this.andLogicForLabels) {
        queryParams['labelsLogic'] = 'AND';
      }
      this.router.navigate(['./'], { relativeTo: this.route, queryParams });
      this.resourceListService.filter(filters, this.andLogicForLabels ? 'AND' : 'OR');
    } else {
      this.clearFilters();
    }
  }

  clearFilters() {
    this.router.navigate(['./'], { relativeTo: this.route, queryParams: {} });
    this.resourceListService.filter([]);
    this.filterOptions.classification.forEach((option) => (option.selected = false));
    this.filterOptions.labelsets.forEach((option) => (option.selected = false));
    this.filterOptions.mainTypes.forEach((option) => (option.selected = false));
    this.filterOptions.hidden = undefined;
  }

  get selectedMainTypeOptions() {
    return this.filterOptions.mainTypes.filter((option) => option.selected);
  }

  get selectedClassificationOptions() {
    return this.filterOptions.classification.filter((option) => option.selected);
  }

  get selectedClassifications() {
    return this.selectedClassificationOptions.map((option) => getLabelFromFilter(option.id));
  }

  get selectedLabelsetOptions() {
    return this.filterOptions.labelsets.filter((option) => option.selected);
  }

  get selectedLabelsets() {
    return this.selectedLabelsetOptions.map((option) => getLabelSetFromFilter(option.id));
  }

  get selectedVisibility() {
    return this.filterOptions.hidden === undefined ? [] : getFilterFromVisibility(this.filterOptions.hidden);
  }

  get selectedDates() {
    const start = this.filterOptions.creation?.start ? [this.filterOptions.creation.start.filter] : [];
    const end = this.filterOptions.creation?.end ? [this.filterOptions.creation.end.filter] : [];
    return start.concat(end);
  }

  get selectedFilters(): string[] {
    return this.getSelectionFor('classification')
      .concat(this.getSelectionFor('labelsets'))
      .concat(this.getSelectionFor('mainTypes'))
      .concat(this.selectedDates)
      .concat(this.selectedVisibility);
  }

  private getSelectionFor(type: 'classification' | 'labelsets' | 'mainTypes') {
    return this.filterOptions[type].filter((option) => option.selected).map((option) => option.value);
  }

  private loadFilters(): Observable<void> {
    return forkJoin([
      this.labelSets.pipe(take(1)),
      this.route.queryParamMap.pipe(take(1)),
      this.resourceListService.prevFilters.pipe(take(1)),
      this.resourceListService.prevLabelsLogic.pipe(take(1)),
    ]).pipe(
      switchMap(([labelSets, queryParams, prevFilters, prevLabelsLogic]) => {
        const faceted = MIME_FACETS.concat(Object.keys(labelSets).map((setId) => `/l/${setId}`));
        return this.resourceCacheService
          .requestFacets(faceted)
          .pipe(map((facets) => ({ facets, labelSets, queryParams, prevFilters, prevLabelsLogic })));
      }),
      map(({ facets, labelSets, queryParams, prevFilters, prevLabelsLogic }) => {
        const previousFilters = queryParams.get('preserveFilters') ? prevFilters : queryParams.getAll('filters');
        this.andLogicForLabels = queryParams.get('preserveFilters')
          ? prevLabelsLogic === 'AND'
          : queryParams.get('labelsLogic') === 'AND';
        this.formatFiltersFromFacets(facets, labelSets, previousFilters);
        if (previousFilters.length > 0) {
          this.onToggleFilter();
        }
      }),
    );
  }

  private formatFiltersFromFacets(
    allFacets: Search.FacetsResult,
    labelSets: LabelSets,
    queryParamsFilters: string[] = [],
  ) {
    const filters = formatFiltersFromFacets(allFacets, queryParamsFilters);
    // some old labelsets might be lowercase while the actual ones on resources are not
    // this fix make them visible
    const nonFacetedLabels = Object.entries(labelSets).reduce((all, [labelSetKey, labelSet]) => {
      labelSet.labels.forEach((label) => {
        const filter = getFilterFromLabel({ labelset: labelSetKey, label: label.title });
        if (!filters.classification.some((v) => v.id === filter)) {
          // we cannot give the counting because the value differs by its case
          all.push(new OptionModel({ id: filter, label: `${labelSet.title}/${label.title} (?)`, value: filter }));
        }
      });
      return all;
    }, [] as OptionModel[]);
    filters.classification = [...filters.classification, ...nonFacetedLabels];
    this.filterOptions = filters;
    this.dateForm.patchValue({
      start: filters.creation?.start?.date,
      end: filters.creation?.end?.date,
    });
    const labels = filters.classification.map((option) => getLabelFromFilter(option.id));
    this.displayedLabelSets = trimLabelSets(labelSets, labels);
    this.cdr.markForCheck();
  }

  onModeChange(mode: string) {
    this.searchMode = mode as SearchModes;
    this.resourceListService.setSearchMode(this.searchMode);
    this.query.pipe(take(1)).subscribe((query) => {
      if (query) {
        this.search();
      }
    });
  }

  getStatusFromParam(param: string): RESOURCE_STATUS | undefined {
    if (param === 'processed') {
      return RESOURCE_STATUS.PROCESSED;
    } else if (param === 'pending') {
      return RESOURCE_STATUS.PENDING;
    } else if (param === 'error') {
      return RESOURCE_STATUS.ERROR;
    } else {
      return undefined;
    }
  }
}
