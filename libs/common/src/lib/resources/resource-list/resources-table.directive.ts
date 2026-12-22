import { ChangeDetectorRef, DestroyRef, Directive, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BulkAction,
  ColumnHeader,
  FeaturesService,
  buildResourceFilterExpression,
  MenuAction,
  PAGE_SIZES,
  ResourceListService,
  UNAUTHORIZED_ICON,
} from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { HeaderCell, IconModel, ModalConfig } from '@guillotinaweb/pastanaga-angular';
import { TranslateService } from '@ngx-translate/core';
import { HIDDEN_PREFIX, Resource, RESOURCE_STATUS, ResourceProperties, SortField, SortOption } from '@nuclia/core';
import { SisModalService, SisToastService } from '@nuclia/sistema';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  defer,
  filter,
  forkJoin,
  from,
  mergeMap,
  Observable,
  of,
  take,
  tap,
  toArray,
} from 'rxjs';
import { delay, finalize, map, switchMap } from 'rxjs/operators';
import { ResourceCacheService } from '../resource-cache.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReprocessModalComponent } from './reprocess-modal/reprocess-modal.component';
import { getOriginalFields } from './reprocess-modal/reprocess-modal.utils';

export const COMMON_COLUMNS = [
  { id: 'title', label: 'resource.title', size: 'minmax(280px, 3fr)', sortable: false },
  {
    id: 'created',
    label: 'generic.date',
    size: '128px',
    centered: true,
    sortable: true,
  },
];

@Directive({ selector: '[stfResourcesTable]' })
export class ResourcesTableDirective implements OnInit {
  protected resourceListService = inject(ResourceListService);
  protected resourceCacheService = inject(ResourceCacheService);
  protected sdk: SDKService = inject(SDKService);
  protected cdr: ChangeDetectorRef = inject(ChangeDetectorRef);
  protected router = inject(Router);
  protected route = inject(ActivatedRoute);
  protected modalService = inject(SisModalService);
  protected toaster = inject(SisToastService);
  protected translate = inject(TranslateService);
  protected features = inject(FeaturesService);
  protected destroyRef = inject(DestroyRef);

  data = this.resourceListService.data;
  sorting = this.resourceListService.sort;
  page = this.resourceListService.page;
  totalPages = this.resourceListService.totalPages;
  totalItems = this.resourceListService.totalItems;
  totalKbResources = this.resourceListService.totalKbResources;
  pageSize = this.resourceListService.pageSize;
  pageSizes = PAGE_SIZES;
  isAdminOrContrib = this.features.isKbAdminOrContrib;

  isSummarizationAuthorized = this.features.authorized.summarization;

  unauthorizedIcon: IconModel = UNAUTHORIZED_ICON;

  private _selection = new BehaviorSubject<string[]>([]);
  set selection(selection: string[]) {
    this._selection.next(selection);
  }
  get selection(): string[] {
    return this._selection.value;
  }

  allSelected = combineLatest([this.data, this._selection]).pipe(
    map(([data, selection]) => data.length > 0 && selection.length === data.length),
  );
  isLoading = false;
  allResourcesSelected = false;

  private _bulkAction: BulkAction = {
    inProgress: false,
    total: 0,
    done: 0,
    errors: 0,
    label: '',
  };
  set bulkAction(value: BulkAction | undefined | null) {
    if (value) {
      // Reset selection when bulk action is done
      if (this._bulkAction.inProgress && !value.inProgress) {
        this.selection = [];
      }
      this._bulkAction = value;
    }
  }
  get bulkAction(): BulkAction {
    return this._bulkAction;
  }

  protected defaultColumns: ColumnHeader[] = COMMON_COLUMNS;
  columns: Observable<ColumnHeader[]> = this.isAdminOrContrib.pipe(
    map((canEdit) => {
      const columns = this.defaultColumns.map(this.getApplySortingMapper());
      return canEdit ? [...columns, { id: 'menu', label: 'generic.actions', size: '96px' }] : [...columns];
    }),
  );
  headerCells: Observable<HeaderCell[]> = this.columns.pipe(map((cells) => cells.map((cell) => new HeaderCell(cell))));
  tableLayout: Observable<string> = combineLatest([this.isAdminOrContrib, this.columns]).pipe(
    map(([canEdit, cells]) => {
      const layout = cells.map((cell) => cell.size).join(' ');
      return canEdit ? `40px ${layout}` : layout;
    }),
  );

  ngOnInit() {
    combineLatest([this.data, this.page])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.clearSelection();
      });
  }

  protected getApplySortingMapper() {
    return (column: ColumnHeader) => {
      if (this.sorting && column.id === this.sorting.field) {
        column.active = true;
        column.descending = this.sorting.order ? this.sorting.order === 'desc' : true;
      }
      return column;
    };
  }

  loadPage(page: number) {
    this.resourceListService.loadPage(page);
  }

  onPageSizeChange(pageSize: number) {
    this.resourceListService.setPageSize(pageSize);
  }

  sortBy(cell: HeaderCell) {
    switch (cell.id) {
      case SortField.title:
      case SortField.created:
      case SortField.modified: {
        const sorting: SortOption = {
          field: cell.id,
          order: cell.descending ? 'desc' : 'asc',
        };
        this.resourceListService.sortBy(sorting);
        break;
      }
    }
  }

  onClickTitle(resource: Resource) {
    this.router.navigate([`../${resource.id}/edit/preview`], { relativeTo: this.route });
  }

  triggerAction(resource: Resource, action: MenuAction) {
    const resourceId = resource.id;
    switch (action) {
      case 'annotate':
        this.router.navigate([`../${resourceId}/edit/annotation`], { relativeTo: this.route });
        break;
      case 'edit':
        this.router.navigate([`../${resourceId}/edit`], { relativeTo: this.route });
        break;
      case 'classify':
        this.router.navigate([`../${resourceId}/edit/classification`], { relativeTo: this.route });
        break;
      case 'memory':
        this.router.navigate([`../${resourceId}/edit/memory`], { relativeTo: this.route });
        break;
      case 'delete':
        this.delete([resource]).subscribe();
        break;
      case 'reprocess':
        this.reprocess([resource]).subscribe();
        break;
      case 'reprocess-strategy':
        this.reprocessStrategy(resource).subscribe();
        break;
      case 'summarize':
        this.isSummarizationAuthorized
          .pipe(
            filter((authorized) => authorized),
            take(1),
            switchMap(() => this.summarize([resource])),
          )
          .subscribe();
        break;
      case 'hide':
        this.changeVisibility([resource], true).subscribe();
        break;
      case 'unhide':
        this.changeVisibility([resource], false).subscribe();
        break;
    }
  }

  bulkSummarize() {
    this.getSelectedResources()
      .pipe(switchMap((resources) => this.summarize(resources)))
      .subscribe();
  }

  summarize(resources: Resource[]) {
    let errors = 0;
    const avoidTabClosing = (event: BeforeUnloadEvent) => event.preventDefault();
    const title = resources.length > 1 ? 'resource.confirm-summarize.plural-title' : 'resource.confirm-summarize.title';
    const description =
      resources.length > 1 ? 'resource.confirm-summarize.plural-description' : 'resource.confirm-summarize.description';
    return this.modalService.openConfirm({ title, description }).onClose.pipe(
      filter((yes) => !!yes),
      tap(() => {
        window.addEventListener('beforeunload', avoidTabClosing);
        this.selection = [];
        this.cdr.markForCheck();
      }),
      switchMap(() => this.sdk.currentKb),
      take(1),
      switchMap((kb) => {
        const bulkActionItems = resources.map((resource) =>
          defer(() =>
            kb.summarize([resource.id]).pipe(
              switchMap((summary) => resource.modify({ summary })),
              catchError(() => {
                errors++;
                return of(null);
              }),
            ),
          ),
        );
        return from(bulkActionItems);
      }),
      mergeMap((obs) => obs, 20),
      toArray(),
      tap((count) => {
        if (count.length > 0) {
          window.removeEventListener('beforeunload', avoidTabClosing);
          if (errors === 0) {
            this.toaster.success('resource.summarization-completed');
          } else {
            this.toaster.error(this.translate.instant('resource.summarization-errors', { count: errors }));
          }
        }
      }),
    );
  }

  private confirmDelete(multiple: boolean) {
    const title = multiple ? 'resource.confirm-delete.plural-title' : 'resource.confirm-delete.title';
    const message = multiple ? 'resource.confirm-delete.plural-description' : 'resource.confirm-delete.description';
    return this.modalService.openConfirm({
      title,
      description: message,
      confirmLabel: 'generic.delete',
      isDestructive: true,
    }).onClose;
  }

  private onDeleteComplete() {
    this.resourceCacheService.invalidate();
    this.resourceCacheService.notifyDeletion();
    this.sdk.refreshCounter(true);
    this.cdr.markForCheck();
  }

  delete(resources: Resource[]) {
    return this.confirmDelete(resources.length > 1).pipe(
      filter((yes) => !!yes),
      tap(() => {
        this.isLoading = true;
        if (resources.length > 1) {
          this.bulkAction = {
            inProgress: true,
            done: 0,
            errors: 0,
            total: resources.length,
            label: 'generic.deleting',
          };
          this.cdr.markForCheck();
        }
      }),
      switchMap(() => {
        const bulkActionItems = resources.map((resource) => this.updateBulkAction(defer(() => resource.delete())));
        return from(bulkActionItems).pipe(
          mergeMap((obs) => obs, 6),
          toArray(),
        );
      }),
      delay(1000),
      switchMap(() => this.resourceListService.loadResources()),
      tap(() => {
        this.manageBulkActionResults('deleting');
        this.onDeleteComplete();
      }),
    );
  }

  deleteAll() {
    return this.confirmDelete(true).pipe(
      filter((yes) => !!yes),
      tap(() => {
        this.isLoading = true;
        this.cdr.markForCheck();
      }),
      switchMap(() =>
        combineLatest([this.resourceListService.filters, this.resourceListService.labelsLogic, this.sdk.currentKb]),
      ),
      take(1),
      switchMap(([filters, labelsLogic, kb]) => {
        let filterExpression = buildResourceFilterExpression(filters, labelsLogic, this.resourceListService.status);
        if (!filterExpression) {
          // To delete everything, we use a filter expression that matches all resources
          filterExpression = { not: { prop: 'resource', id: '11111111-1111-1111-1111-111111111111' } };
        }
        return kb.deleteAllResources({ filter_expression: { resource: filterExpression } });
      }),
      tap(() => this.toaster.warning('resource.delete-all-warning')),
      switchMap(() =>
        // Wait until all the resources are deleted (notifications triggers totalItems refresh)
        this.resourceListService.totalItems.pipe(
          takeUntilDestroyed(this.destroyRef),
          filter((total) => total === 0),
          take(1),
        ),
      ),
      catchError(() => {
        this.toaster.error('error.deleting-resource');
        return of(null);
      }),
      tap(() => {
        this.afterBulkActions();
        this.onDeleteComplete();
      }),
    );
  }

  bulkDelete() {
    combineLatest([this.resourceListService.query, this.resourceListService.filters])
      .pipe(
        take(1),
        switchMap(([query, filters]) => {
          // If all the resources are selected, we can delete them with a single request.
          // Except when a visibility filter or query is applied, since filter expressions don't support them.
          const hasVisibilityFilter = filters.some((filter) => filter.startsWith(HIDDEN_PREFIX));
          const canUseSingleRequest = this.allResourcesSelected && !hasVisibilityFilter && !query;
          if (canUseSingleRequest) {
            return this.deleteAll();
          } else {
            const resourcesObs = this.allResourcesSelected ? this.getAllResources() : this.getSelectedResources();
            return resourcesObs.pipe(switchMap((resources) => this.delete(resources)));
          }
        }),
        finalize(() => {
          if (this.allResourcesSelected) {
            this.allResourcesSelected = false;
            this.cdr.markForCheck();
          }
        }),
      )
      .subscribe();
  }

  reprocess(resources: Resource[]) {
    const title = resources.length > 1 ? 'resource.confirm-reprocess.plural-title' : 'resource.confirm-reprocess.title';
    const description =
      resources.length > 1 ? 'resource.confirm-reprocess.plural-description' : 'resource.confirm-reprocess.description';

    return this.reprocessConfirmed(
      resources,
      this.modalService
        .openConfirm({
          title,
          description,
        })
        .onClose.pipe(filter((yes) => !!yes)),
      (resource) => resource.reprocess(),
    );
  }

  private reprocessConfirmed<T>(
    resources: Resource[],
    confirmed: Observable<T>,
    job: (resource: Resource, value: T) => Observable<void>,
  ) {
    const wait: number = this.resourceListService.status === RESOURCE_STATUS.ERROR ? 2000 : 1000;
    return confirmed.pipe(
      tap(() => {
        this.isLoading = true;
        if (resources.length > 1) {
          this.bulkAction = {
            inProgress: true,
            done: 0,
            errors: 0,
            total: resources.length,
            label: 'generic.reindexing',
          };
          this.cdr.markForCheck();
        }
      }),
      switchMap((value) =>
        from(resources.map((resource) => this.updateBulkAction(defer(() => job(resource, value))))).pipe(
          mergeMap((obs) => obs, 6),
          toArray(),
        ),
      ),
      delay(wait),
      switchMap(() => this.resourceListService.loadResources()),
      tap(() => {
        this.manageBulkActionResults('reprocessing');
        this.sdk.refreshCounter(true);
        this.cdr.markForCheck();
      }),
    );
  }

  reprocessStrategy(resources: Resource) {
    return this.modalService
      .openModal(ReprocessModalComponent, new ModalConfig({ data: { resourceId: resources.id } }))
      .onClose.pipe(
        filter((refresh) => !!refresh),
        switchMap(() => this.resourceListService.loadResources(true, false)),
      );
  }

  bulkReprocess() {
    this.runBulkReprocess((resources) => this.reprocess(resources));
  }

  bulkReprocessStrategy() {
    this.runBulkReprocess((resources) =>
      resources.length === 1 ? this.reprocessStrategy(resources[0]) : this.reprocessStrategyInBulk(resources),
    );
  }

  private runBulkReprocess(action: (resources: Resource[]) => Observable<unknown>) {
    const resourcesObs = this.allResourcesSelected ? this.getAllResources() : this.getSelectedResources();
    resourcesObs.pipe(switchMap(action)).subscribe({
      next: () => {
        if (this.allResourcesSelected) {
          this.toaster.info('resource.reindex-all-info');
          this.allResourcesSelected = false;
        }
      },
      error: () => {
        this.allResourcesSelected = false;
      },
    });
  }

  protected reprocessStrategyInBulk(resources: Resource[]) {
    return this.reprocessConfirmed(
      resources,
      this.modalService
        .openModal(ReprocessModalComponent, new ModalConfig({ data: { bulk: true } }))
        .onClose.pipe(filter((strategy): strategy is string => !!strategy)),
      (resource, strategy) => this.applyExtractStrategy(resource.id, strategy),
    );
  }

  private applyExtractStrategy(resourceId: string, strategy: string): Observable<void> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.getResource(resourceId, [ResourceProperties.BASIC, ResourceProperties.VALUES])),
      switchMap((resource) =>
        from(getOriginalFields(resource)).pipe(
          mergeMap((field) => resource.patchField(field.field_type, field.field_id, { extract_strategy: strategy })),
          toArray(),
        ),
      ),
      map(() => undefined),
    );
  }

  changeVisibility(resources: Resource[], hide: boolean) {
    this.isLoading = true;
    if (resources.length > 1) {
      this.bulkAction = {
        inProgress: true,
        done: 0,
        errors: 0,
        total: resources.length,
        label: hide ? 'resource.hiding' : 'resource.unhiding',
      };
      this.cdr.markForCheck();
    }
    const bulkActionItems = resources.map((resource) =>
      this.updateBulkAction(defer(() => resource.modify({ hidden: hide }))),
    );
    return from(bulkActionItems).pipe(
      mergeMap((obs) => obs, 6),
      toArray(),
      delay(1000),
      switchMap(() => this.resourceListService.loadResources()),
      tap(() => {
        this.manageBulkActionResults(hide ? 'hiding' : 'unhiding');
        this.sdk.refreshCounter(true);
        this.cdr.markForCheck();
      }),
    );
  }

  bulkChangeVisibility(hide: boolean) {
    const resourcesObs = this.allResourcesSelected ? this.getAllResources() : this.getSelectedResources();
    resourcesObs.pipe(switchMap((resources) => this.changeVisibility(resources, hide))).subscribe();
    if (this.allResourcesSelected) {
      this.allResourcesSelected = false;
    }
  }

  toggleAll() {
    forkJoin([this.allSelected.pipe(take(1)), this.data.pipe(take(1))]).subscribe(([allSelected, rows]) => {
      this.selection = allSelected ? [] : rows.map((row) => row.resource.id);
      this.cdr.detectChanges();
    });
  }

  toggleSelection(resourceId: string) {
    if (this.selection.includes(resourceId)) {
      this.selection = this.selection.filter((id) => id !== resourceId);
    } else {
      this.selection = this.selection.concat([resourceId]);
    }
  }

  selectAllResources() {
    this.allResourcesSelected = true;
    this.selection = [];
  }

  deleteAllResources() {
    this.selectAllResources();
    this.bulkDelete();
  }

  clearSelection() {
    this.allResourcesSelected = false;
    this.selection = [];
  }

  protected getSelectedResources(): Observable<Resource[]> {
    return this.data.pipe(
      take(1),
      map((data) => data.filter((row) => this.selection.includes(row.resource.id)).map((row) => row.resource)),
    );
  }

  protected updateBulkAction(observable: Observable<void>): Observable<any> {
    return observable.pipe(
      tap(() => {
        this.bulkAction = {
          ...this.bulkAction,
          done: this.bulkAction.done + 1,
        };
        this.cdr.markForCheck();
      }),
      catchError(() => {
        this.bulkAction = {
          ...this.bulkAction,
          errors: this.bulkAction.errors + 1,
        };
        return of(null);
      }),
    );
  }

  protected manageBulkActionResults(action: 'reprocessing' | 'deleting' | 'hiding' | 'unhiding' | 'labelling') {
    if (this.bulkAction.errors > 0) {
      const message = this.translate.instant(
        this.bulkAction.errors > 1 ? `error.${action}-resources` : `error.${action}-resource`,
        { count: this.bulkAction.errors },
      );
      this.toaster.error(message);
    } else {
      this.selection = [];
    }
    this.afterBulkActions();
  }

  private afterBulkActions() {
    this.isLoading = false;
    this.bulkAction = { inProgress: false, total: 0, done: 0, errors: 0, label: '' };
    this.cdr.markForCheck();
  }

  protected getAllResources(): Observable<Resource[]> {
    this.isLoading = true;
    return this.resourceListService.getAllResources(this.sorting, this.resourceListService.status, true).pipe(
      tap(() => {
        this.isLoading = false;
        this.cdr.markForCheck();
      }),
      map((result) => result.resources),
    );
  }
}
