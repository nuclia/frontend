import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { ModalRef, PaButtonModule, PaExpanderModule, PaModalModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  getLabelFromFilter,
  getLabelSetFromFilter,
  Label,
  LABEL_FILTER_PREFIX,
  LabelSet,
  LabelSetKind,
} from '@nuclia/core';
import { SisToastService } from '@nuclia/sistema';
import { SDKService } from '@progress/pdp-app-core';
import { catchError, concatMap, forkJoin, map, Observable, of, shareReplay, switchMap, take, toArray } from 'rxjs';
import { LabelsService } from '../../labels.service';
import { LABEL_MAIN_COLORS } from '../utils';

@Component({
  templateUrl: './missing-labels-dialog.component.html',
  styleUrl: './missing-labels-dialog.component.scss',
  imports: [PaModalModule, TranslatePipe, CommonModule, PaButtonModule, PaExpanderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissingLabelsDialogComponent {
  private sdk = inject(SDKService);
  saving = false;
  private _allLabels: Observable<{ [labelSet: string]: string[] }> = this.sdk.currentKb.pipe(
    take(1),
    switchMap((kb) =>
      kb.catalog('', { faceted: [`/${LABEL_FILTER_PREFIX}`] }).pipe(
        switchMap((results) => {
          if (results.type === 'error') throw new Error('Error');
          const facets = Object.keys(results.fulltext?.facets?.[`/${LABEL_FILTER_PREFIX}`] || {});
          return facets.length === 0
            ? of({})
            : kb.catalog('', { faceted: facets }).pipe(
                map((results) => {
                  if (results.type === 'error') throw new Error('Error');
                  return Object.entries(results.fulltext?.facets || {}).reduce(
                    (acc, [labelSet, labels]) => {
                      acc[getLabelSetFromFilter(labelSet)] = Object.keys(labels).map(
                        (label) => getLabelFromFilter(label).label,
                      );
                      return acc;
                    },
                    {} as { [labelSet: string]: string[] },
                  );
                }),
              );
        }),
      ),
    ),
  );
  missingLabels = forkJoin([this._allLabels, this.labelsService.labelSets.pipe(take(1))]).pipe(
    map(([allLabels, declaredLabels]) => {
      const declaredLabelsets = Object.keys(declaredLabels || {});
      return Object.entries(allLabels).reduce(
        (acc, [labelSet, labels]) => {
          const matchingLabelset = declaredLabelsets.find(
            (declaredLabelset) => declaredLabelset.toLocaleLowerCase() === labelSet.toLocaleLowerCase(),
          );
          labelSet = matchingLabelset || labelSet;
          const missing = labels.filter(
            (label) => !(declaredLabels?.[labelSet]?.labels?.map((label) => label.title) || []).includes(label),
          );
          if (missing.length > 0) {
            acc[labelSet] = { title: declaredLabels?.[labelSet]?.title || labelSet, labels: missing };
          }
          return acc;
        },
        {} as { [labelSet: string]: { title: string; labels: string[] } },
      );
    }),
    shareReplay(1),
  );
  hasMissingLabels = this.missingLabels.pipe(map((missing) => Object.keys(missing).length > 0));

  constructor(
    public modal: ModalRef,
    private labelsService: LabelsService,
    private toaster: SisToastService,
    private translate: TranslateService,
    private cdr: ChangeDetectorRef,
  ) {}

  declare() {
    this.saving = true;
    this.cdr.markForCheck();
    forkJoin([this.missingLabels.pipe(take(1)), this.labelsService.labelSets.pipe(take(1))])
      .pipe(
        map(([missingLabels, declaredLabels]) => {
          return Object.entries(missingLabels).map(([labelSet, data]) => {
            const declaredLabelSet = declaredLabels?.[labelSet];
            const missing: Label[] = data.labels.map((title) => ({ title }));
            const payload: LabelSet = declaredLabelSet
              ? {
                  ...declaredLabelSet,
                  labels: [...declaredLabelSet.labels, ...missing],
                }
              : {
                  title: labelSet,
                  color: LABEL_MAIN_COLORS[0],
                  multiple: true,
                  kind: [LabelSetKind.RESOURCES],
                  labels: missing,
                };
            return this.labelsService.saveLabelSet(labelSet, payload).pipe(
              catchError((error) => {
                if (error?.status === 422) {
                  if (error?.body?.detail?.[0]?.type === 'value_error') {
                    this.toaster.error(this.translate.instant('label-set.duplicate-labels', { title: payload.title }));
                  } else {
                    this.toaster.error(this.translate.instant('label-set.duplicate-title', { title: payload.title }));
                  }
                } else {
                  this.toaster.error('label-set.error');
                }
                return of(undefined);
              }),
            );
          });
        }),
        switchMap((observables) =>
          // NOTE: the backend does not support creating label sets in parallel
          of(...observables).pipe(
            concatMap((obs) => obs),
            toArray(),
          ),
        ),
        switchMap(() => this.labelsService.refreshLabelsSets()),
      )
      .subscribe(() => {
        this.modal.close();
      });
  }
}
