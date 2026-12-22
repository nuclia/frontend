import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  PaButtonModule,
  PaDateTimeModule,
  PaDropdownModule,
  PaPopupModule,
  PaTableModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { NUCLIA_STANDARD_SEARCH_CONFIG, Widget } from '@nuclia/core';
import { InfoCardComponent, SisModalService } from '@nuclia/sistema';
import { combineLatest, filter, map, Observable, shareReplay, switchMap, take } from 'rxjs';
import { DEFAULT_RAO_WIDGET_CONFIG, DEFAULT_WIDGET_CONFIG } from '../search-widget.models';
import { SearchWidgetService } from '../search-widget.service';
import { CreateWidgetDialogComponent } from './dialogs';

interface WidgetWithModel extends Widget.Widget {
  generativeModel?: string;
}

@Component({
  selector: 'stf-widget-list',
  imports: [
    CommonModule,
    TranslatePipe,
    PaButtonModule,
    InfoCardComponent,
    PaTableModule,
    PaDateTimeModule,
    RouterLink,
    PaDropdownModule,
    PaPopupModule,
  ],
  templateUrl: './widget-list.component.html',
  styleUrl: './widget-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WidgetListComponent {
  private sdk = inject(SDKService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private searchWidgetService = inject(SearchWidgetService);
  private modalService = inject(SisModalService);
  private navigationService = inject(NavigationService);

  inArag = this.navigationService.inArag();

  defaultModel = this.sdk.currentKb.pipe(
    switchMap((kb) => kb.getConfiguration()),
    map((config) => config['generative_model'] || ''),
    shareReplay(1),
  );

  kbWidgetList: Observable<WidgetWithModel[]> = combineLatest([
    this.searchWidgetService.widgetList,
    this.searchWidgetService.supportedSearchConfigurations,
    this.defaultModel,
  ]).pipe(
    map(([widgets, searchConfigs, defaultModel]) =>
      widgets.map((widget) => ({
        ...widget,
        generativeModel:
          searchConfigs.find((config) => config.id === widget.searchConfigId)?.generativeAnswer?.generativeModel ||
          defaultModel,
      })),
    ),
  );
  widgetList: Observable<WidgetWithModel[]> = this.inArag.pipe(
    switchMap((inArag) => (inArag ? this.searchWidgetService.widgetList : this.kbWidgetList)),
  );

  emptyList: Observable<boolean> = this.widgetList.pipe(map((list) => list.length === 0));

  modelNames = this.sdk.currentKb.pipe(
    switchMap((kb) => kb.getLearningSchema()),
    map(
      (schema) =>
        schema['generative_model']?.options?.reduce(
          (acc, model) => {
            acc[model.value] = model.name;
            return acc;
          },
          {} as { [key: string]: string },
        ) || {},
    ),
    shareReplay(1),
  );

  createWidget() {
    this.modalService
      .openModal(CreateWidgetDialogComponent)
      .onClose.pipe(
        filter((confirmed) => !!confirmed),
        map((widgetName) => widgetName as string),
        switchMap((widgetName) =>
          this.inArag.pipe(
            take(1),
            switchMap((inArag) => {
              if (inArag) {
                return this.searchWidgetService.createRaoWidget(widgetName, DEFAULT_RAO_WIDGET_CONFIG);
              }
              return this.searchWidgetService.createWidget(
                widgetName,
                DEFAULT_WIDGET_CONFIG,
                NUCLIA_STANDARD_SEARCH_CONFIG.id,
              );
            }),
            switchMap((widgetSlug) => this.router.navigate(['.', widgetSlug], { relativeTo: this.route })),
          ),
        ),
      )
      .subscribe();
  }

  openPreview(slug: string) {
    this.router.navigate(['./', slug], { relativeTo: this.route });
  }

  rename(slug: string, name: string) {
    this.searchWidgetService.renameWidget(slug, name).subscribe();
  }

  duplicateAsNew(widget: Widget.Widget) {
    this.searchWidgetService
      .duplicateWidget(widget)
      .subscribe((slug) => this.router.navigate(['./', slug], { relativeTo: this.route }));
  }

  delete(slug: string, name: string) {
    this.searchWidgetService.deleteWidget(slug, name).subscribe();
  }
}
