import { inject, Injectable } from '@angular/core';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { SDKService } from '@progress/pdp-app-core';
import { LabelSet, LabelSetKind, LabelSets } from '@nuclia/core';
import {
  BehaviorSubject,
  distinctUntilKeyChanged,
  filter,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { LabelSetCounts } from './label-sets/model';

@Injectable({
  providedIn: 'root',
})
export class LabelsService {
  private _labelsSubject = new BehaviorSubject<LabelSets | null>(null);
  labelSets = this._labelsSubject.asObservable();
  resourceLabelSets = this.labelSets.pipe(
    filter((labels) => !!labels),
    map((labels) => this.filterByKind(labels, LabelSetKind.RESOURCES)),
    // filter intentionally excludes null — shareReplay never caches a null value.
    // initLabelSets() transitions directly between KB label sets without a null gap.
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  textBlockLabelSets = this.labelSets.pipe(
    filter((labels) => !!labels),
    map((labels) => this.filterByKind(labels, LabelSetKind.PARAGRAPHS)),
    // filter intentionally excludes null — shareReplay never caches a null value.
    // initLabelSets() transitions directly between KB label sets without a null gap.
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  hasResourceLabelSets = this.resourceLabelSets.pipe(map((sets) => !!sets && Object.keys(sets).length > 0));
  hasTextBlockLabelSets = this.textBlockLabelSets.pipe(map((sets) => !!sets && Object.keys(sets).length > 0));

  labelSetsCount: Observable<LabelSetCounts> = this.labelSets.pipe(
    map((labelsets) => {
      if (!labelsets) {
        return { [LabelSetKind.RESOURCES]: 0, [LabelSetKind.PARAGRAPHS]: 0 };
      }
      return Object.values(labelsets).reduce(
        (count, labelSet) => {
          if (labelSet.kind.includes(LabelSetKind.RESOURCES)) {
            count[LabelSetKind.RESOURCES]++;
          } else if (labelSet.kind.includes(LabelSetKind.PARAGRAPHS)) {
            count[LabelSetKind.PARAGRAPHS]++;
          }
          return count;
        },
        { [LabelSetKind.RESOURCES]: 0, [LabelSetKind.PARAGRAPHS]: 0 },
      );
    }),
  );
  sdk = inject(SDKService);

  initLabelSets() {
    this.sdk.currentKb
      .pipe(
        filter((kb) => !!kb),
        distinctUntilKeyChanged('id'),
        switchMap(() => this.sdk.isArag.pipe(take(1))),
        switchMap((isArag) => (isArag ? of(undefined) : this.refreshLabelsSets())),
      )
      .subscribe();
  }

  hasLabel(setId: string, labelName: string): Observable<boolean> {
    return this.labelSets.pipe(
      filter((sets) => !!sets),
      take(1),
      map((sets) =>
        Object.entries(sets as LabelSets).some(
          ([key, value]) => key === setId && value.labels.some((label) => label.title === labelName),
        ),
      ),
    );
  }

  private filterByKind(labels: LabelSets | null, kind: LabelSetKind): LabelSets | null {
    if (labels) {
      const filtered: LabelSets = {};
      Object.entries(labels).forEach(([key, labelSet]) => {
        if (labelSet.kind.length === 0 || labelSet.kind.includes(kind)) {
          filtered[key] = labelSet;
        }
      });
      return filtered;
    } else {
      return labels;
    }
  }

  refreshLabelsSets(): Observable<LabelSets> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.getLabels()),
      tap((labels) => this._labelsSubject.next(labels)),
    );
  }

  saveLabelSet(setId: string, labelSet: LabelSet) {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.setLabelSet(setId, labelSet)),
    );
  }

  deleteLabelSet(setId: string) {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.deleteLabelSet(setId)),
    );
  }
}
