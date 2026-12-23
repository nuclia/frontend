import { inject, Injectable } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { STFUtils } from '@flaps/core';
import { ModalConfig } from '@guillotinaweb/pastanaga-angular';
import { LOCAL_STORAGE } from '@ng-web-apis/common';
import { TranslateService } from '@ngx-translate/core';
import { getWidgetParameters, NUCLIA_STANDARD_SEARCH_CONFIG, Widget } from '@nuclia/core';
import { SisModalService, SisToastService } from '@nuclia/sistema';
import { BackendConfigurationService, SDKService } from '@progress/pdp-app-core';
import { delay, filter, forkJoin, map, Observable, Subject, switchMap, take } from 'rxjs';
import { catchError, debounceTime, tap } from 'rxjs/operators';
import { ResourceViewerService } from '../resources';
import { SearchWidgetStorageService } from './search-widget-storage.service';
import { DEFAULT_WIDGET_CONFIG, SAVED_CONFIG_KEY } from './search-widget.models';
import { DuplicateWidgetDialogComponent, RenameWidgetDialogComponent } from './widgets/dialogs';

@Injectable({
  providedIn: 'root',
})
export class SearchWidgetService {
  private sdk = inject(SDKService);
  private translate = inject(TranslateService);
  private backendConfig = inject(BackendConfigurationService);
  private sanitizer = inject(DomSanitizer);
  private storage = inject(LOCAL_STORAGE);
  private modalService = inject(SisModalService);
  private viewerService = inject(ResourceViewerService);
  private searchWidgetStorage = inject(SearchWidgetStorageService);
  private toaster = inject(SisToastService);

  private currentQuery = '';
  private currentFilters: string[] = [];
  private _searchTriggered = new Subject<void>();
  private _widgetPreview = new Subject<{ preview: SafeHtml; snippet: string; synchSnippet?: string }>();
  private _logs = new Subject<any>();
  widgetPreview = this._widgetPreview.asObservable();
  logs = this._logs.asObservable();
  searchTriggered = this._searchTriggered.asObservable();
  private _generateWidgetSnippetSubject = new Subject<{
    currentConfig: Widget.AnySearchConfiguration;
    widgetOptions: Widget.WidgetConfiguration;
    widgetId?: string;
    scrollContainer?: string;
    previewCssPath?: string;
  }>();
  private _generateRaoWidgetSnippetSubject = new Subject<{
    widgetOptions: Widget.RaoWidgetConfiguration;
  }>();
  searchConfigurations = this.searchWidgetStorage.searchConfigurations;
  supportedSearchConfigurations = this.searchConfigurations.pipe(
    map((configs) => configs.filter((config) => config.type === 'config')),
  );
  widgetList = this.searchWidgetStorage.widgetList;

  constructor() {
    this._generateWidgetSnippetSubject
      .pipe(
        debounceTime(300),
        switchMap(({ currentConfig, widgetOptions, widgetId, scrollContainer, previewCssPath }) =>
          this._generateWidgetSnippet(currentConfig, widgetOptions, widgetId, scrollContainer, previewCssPath),
        ),
        delay(100), // wait for the widget to render
        tap(() => this.reinitWidgetPreview()),
      )
      .subscribe();
    this._generateRaoWidgetSnippetSubject
      .pipe(
        debounceTime(300),
        switchMap(({ widgetOptions }) => this._generateRaoWidgetSnippet(widgetOptions)),
        delay(100), // wait for the widget to render
        tap(() => this.reinitWidgetPreview()),
      )
      .subscribe();
  }

  getSelectedSearchConfig(kbId: string, configs: Widget.AnySearchConfiguration[]): Widget.AnySearchConfiguration {
    const standardConfiguration = { ...NUCLIA_STANDARD_SEARCH_CONFIG };
    const savedConfigMap: { [kbId: string]: string } = JSON.parse(this.storage.getItem(SAVED_CONFIG_KEY) || '{}');
    const savedConfigId = savedConfigMap[kbId];
    if (!savedConfigId) {
      return standardConfiguration;
    }
    const savedConfig = configs.find((config) => config.id === savedConfigId);
    if (savedConfig) {
      return savedConfig;
    } else {
      return standardConfiguration;
    }
  }

  saveSearchConfig(kbId: string, name: string, config: Widget.AnySearchConfiguration, select = true) {
    return this.searchWidgetStorage.storeSearchConfig(name, config).pipe(
      catchError((error) => {
        this.toaster.error('search.configuration.save-error');
        throw error;
      }),
      tap(() => {
        if (select) {
          this.saveSelectedSearchConfig(kbId, name);
        }
      }),
    );
  }

  saveSelectedSearchConfig(kbId: string, name: string) {
    const selectionMap: { [kbId: string]: string } = JSON.parse(this.storage.getItem(SAVED_CONFIG_KEY) || '{}');
    selectionMap[kbId] = name;
    this.storage.setItem(SAVED_CONFIG_KEY, JSON.stringify(selectionMap));
  }
  deleteSearchConfig(configId: string) {
    return this.searchWidgetStorage.deleteSearchConfig(configId);
  }

  confirmDeleteSearchConfiguration(configId: string) {
    return this.modalService
      .openConfirm({
        title: this.translate.instant('search.configuration.delete-config-confirm.title', { configName: configId }),
        description: 'search.configuration.delete-config-confirm.description',
        confirmLabel: 'generic.delete',
        isDestructive: true,
      })
      .onClose.pipe(map((confirmed) => !!confirmed));
  }

  generateWidgetSnippet(
    currentConfig: Widget.AnySearchConfiguration,
    widgetOptions: Widget.WidgetConfiguration = DEFAULT_WIDGET_CONFIG,
    widgetId?: string,
    scrollContainer?: string,
    previewCssPath?: string,
  ) {
    this._generateWidgetSnippetSubject.next({
      currentConfig,
      widgetOptions,
      widgetId,
      scrollContainer,
      previewCssPath,
    });
  }

  generateWidgetSnippetForEmbed(
    currentConfig: Widget.AnySearchConfiguration,
    widgetOptions: Widget.WidgetConfiguration = DEFAULT_WIDGET_CONFIG,
    widgetId?: string,
    scrollContainer?: string,
    previewCssPath?: string,
  ) {
    return this._generateWidgetSnippet(currentConfig, widgetOptions, widgetId, scrollContainer, previewCssPath);
  }

  private _generateWidgetSnippet(
    currentConfig: Widget.AnySearchConfiguration,
    widgetOptions: Widget.WidgetConfiguration,
    widgetId?: string,
    scrollContainer?: string,
    previewCssPath?: string,
  ): Observable<{ preview: SafeHtml; snippet: string; synchSnippet?: string }> {
    this.deleteWidgetPreview();

    let tagName;
    switch (widgetOptions.widgetMode) {
      case 'popup':
        tagName = 'nuclia-popup';
        break;
      case 'chat':
        tagName = 'nuclia-chat';
        break;
      case 'floating-chat':
        tagName = 'nuclia-floating-chat';
        break;
      default:
        tagName = 'nuclia-search-bar';
    }
    const isPopupStyle = widgetOptions.widgetMode === 'popup';
    const isSearchMode = !widgetOptions.widgetMode || widgetOptions.widgetMode === 'page';
    const scriptSrc = `${this.backendConfig.getCDN()}/nuclia-widget.umd.js`;
    const widgetParameters =
      currentConfig.type === 'config'
        ? getWidgetParameters(currentConfig, widgetOptions)
        : ({ features: currentConfig.value.kind === 'ask' ? 'answers' : '' } as { [key: string]: any });
    const parameters = widgetParameters
      ? Object.entries(widgetParameters)
          .filter(([, value]) => !!value)
          .map(([key, value]) => {
            if (typeof value === 'number') {
              return `\n  ${key}="${value}"`;
            }
            return `\n  ${key}="${this.escapeParameter(value || '')}"`;
          })
          .join('')
      : '';

    return forkJoin([this.sdk.currentKb.pipe(take(1)), this.sdk.currentAccount.pipe(take(1))]).pipe(
      map(([kb, account]) => {
        const zone = `zone="${this.sdk.nuclia.options.zone}"`;
        const apiKey = `apikey="YOUR_API_TOKEN"`;
        const privateDetails =
          kb.state === 'PRIVATE'
            ? `\n  state="${kb.state}"\n  account="${account.id}"\n  kbslug="${kb.slug}"\n  ${apiKey}`
            : '';
        let backend = '';
        if (!this.backendConfig.getAPIURL().includes('rag.progress.cloud')) {
          backend = `\n  backend="${this.backendConfig.getAPIURL()}"`;
        }
        let cdn = '';
        if (!this.backendConfig.getCDN().includes('rag.progress.cloud')) {
          cdn = `\n  cdn="${this.backendConfig.getCDN()}/"`;
        }
        let searchConfigId = '';
        if (currentConfig.type === 'api') {
          searchConfigId = `\n  search_config_id="${currentConfig.id}"`;
        }
        let baseSnippet = `<${tagName}\n  knowledgebox="${kb.id}"`;
        baseSnippet += `\n  ${zone}${privateDetails}${backend}${cdn}${parameters}${searchConfigId}`;
        baseSnippet += `></${tagName}>\n`;
        if (isPopupStyle) {
          baseSnippet += `<div data-nuclia="search-widget-button">Click here to open the Nuclia search widget</div>`;
        } else if (isSearchMode) {
          const theme = widgetParameters?.mode ? `\n mode="${widgetParameters.mode}"` : '';
          baseSnippet += `<nuclia-search-results ${theme}></nuclia-search-results>`;
        }

        const snippet = `<script src="${scriptSrc}"></script>\n${baseSnippet}`.replace(
          /knowledgebox=/g,
          `audit_metadata='{"config":"${currentConfig.id}","widget":"${widgetId}"}'\n  knowledgebox=`,
        );
        let synchSnippet: string | undefined;
        if (widgetId) {
          const accountParam = privateDetails ? '' : `\n  account="${account.id}"`;
          synchSnippet = snippet
            .replace(parameters, '')
            .replace(`></${tagName}>`, `${accountParam}\n  widget_id="${widgetId}"></${tagName}>`);
        }
        const previewCssAttribute = previewCssPath ? ` csspath="${this.escapeParameter(previewCssPath)}"` : '';
        const preview = this.sanitizer.bypassSecurityTrustHtml(
          baseSnippet
            .replace('zone=', `client="dashboard" zone=`)
            .replace('features="', `features="debug,`)
            .replace(apiKey, '')
            .replace(
              '<nuclia-search-results',
              `<nuclia-search-results scrollableContainerSelector="${scrollContainer}"${previewCssAttribute}`,
            ),
        );

        this._widgetPreview.next({ snippet, preview, synchSnippet });
        return { snippet, preview, synchSnippet };
      }),
    );
  }

  generateRaoWidgetSnippet(widgetOptions: Widget.RaoWidgetConfiguration = {} as Widget.RaoWidgetConfiguration) {
    this._generateRaoWidgetSnippetSubject.next({ widgetOptions });
  }

  private _generateRaoWidgetSnippet(
    widgetOptions: Widget.RaoWidgetConfiguration,
  ): Observable<{ preview: SafeHtml; snippet: string }> {
    this.deleteWidgetPreview();

    const tagName = 'nuclia-arag-widget';
    const scriptSrc = `${this.backendConfig.getCDN()}/nuclia-arag-widget.umd.js`;
    const workflow = widgetOptions.workflow === 'default' ? '' : `\n  workflow="${widgetOptions.workflow}"`;
    const darkMode = widgetOptions.darkMode === 'dark' ? '\n  mode="dark"' : '';
    const parameters = `${workflow}${darkMode}`;

    return forkJoin([this.sdk.currentArag.pipe(take(1)), this.sdk.currentAccount.pipe(take(1))]).pipe(
      map(([arag, account]) => {
        const zone = `zone="${this.sdk.nuclia.options.zone}"`;
        const apiKey = `apikey="YOUR_API_TOKEN"`;
        const privateDetails = `\n  ${apiKey}`;
        let backend = '';
        if (!this.backendConfig.getAPIURL().includes('rag.progress.cloud')) {
          backend = `\n  backend="${this.backendConfig.getAPIURL()}"`;
        }
        let cdn = '';
        if (!this.backendConfig.getCDN().includes('rag.progress.cloud')) {
          cdn = `\n  cdn="${this.backendConfig.getCDN()}/"`;
        }
        let baseSnippet = `<${tagName}\n  arag="${arag.id}"`;
        baseSnippet += `\n  ${zone}${privateDetails}${backend}${cdn}${parameters}`;
        baseSnippet += `></${tagName}>\n`;

        const snippet = `<script src="${scriptSrc}"></script>\n${baseSnippet}`;

        const preview = this.sanitizer.bypassSecurityTrustHtml(
          baseSnippet.replace('zone=', `account="${account.id}" client="dashboard" zone=`).replace(apiKey, ''),
        );

        this._widgetPreview.next({ snippet, preview });
        return { snippet, preview };
      }),
    );
  }

  escapeParameter(prompt: string) {
    return prompt.trim().replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
  }

  resetSearchQuery() {
    this.currentQuery = '';
    this.currentFilters = [];
  }

  private reinitWidgetPreview() {
    const searchWidget = document.getElementsByTagName('nuclia-search-bar')[0] as unknown as any;
    if (this.currentQuery) {
      searchWidget?.search(this.currentQuery, this.currentFilters, true);
    }
    searchWidget?.addEventListener('search', (event: { detail: { query: string; filters: string[] } }) => {
      this.currentQuery = event.detail.query;
      this.currentFilters = event.detail.filters;
      this._searchTriggered.next();
    });
    searchWidget?.addEventListener('resetQuery', () => {
      this.currentQuery = '';
      this.currentFilters = [];
    });
    searchWidget?.addEventListener('logs', (event: { detail: any }) => {
      this._logs.next(event.detail);
    });
    this.viewerService.handleBackButton(searchWidget);
    this.viewerService.init('nuclia-search-results');
  }

  private deleteWidgetPreview() {
    const tags = ['nuclia-search', 'nuclia-search-bar', 'nuclia-search-results', 'nuclia-arag-widget'];
    tags.forEach((tag) => {
      const elements = document.getElementsByTagName(tag);
      Array.from(elements).forEach((element) => {
        if (typeof (element as any).$$c?.$destroy === 'function') {
          (element as any).$$c?.$destroy();
        }
        element.remove();
      });
    });
  }

  /**
   * Create a widget and return its slug.
   *
   * @param name
   * @param widgetConfig
   * @param searchConfigId
   */
  createWidget(name: string, widgetConfig: Widget.WidgetConfiguration, searchConfigId: string): Observable<string> {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        let slug = STFUtils.generateSlug(name);
        // if slug already exists in this KB, make it unique
        if (storedWidgets.find((widget) => widget.slug === slug)) {
          slug = `${slug}-${STFUtils.generateRandomSlugSuffix()}`;
        }
        storedWidgets.push({
          slug,
          name,
          searchConfigId,
          widgetConfig,
          creationDate: new Date().toISOString(),
        });
        return this.searchWidgetStorage.storeWidgets(storedWidgets).pipe(map(() => slug));
      }),
    );
  }
  /**
   * Create a RAO widget and return its slug.
   *
   * @param name
   * @param widgetConfig
   */
  createRaoWidget(name: string, raoWidgetConfig: Widget.RaoWidgetConfiguration): Observable<string> {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        let slug = STFUtils.generateSlug(name);
        // if slug already exists in this KB, make it unique
        if (storedWidgets.find((widget) => widget.slug === slug)) {
          slug = `${slug}-${STFUtils.generateRandomSlugSuffix()}`;
        }
        storedWidgets.push({
          slug,
          name,
          raoWidgetConfig,
          creationDate: new Date().toISOString(),
        });
        return this.searchWidgetStorage.storeWidgets(storedWidgets).pipe(map(() => slug));
      }),
    );
  }

  updateWidget(widgetSlug: string, widgetConfig: Widget.WidgetConfiguration, searchConfigId: string) {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        const widget = storedWidgets.find((widget) => widget.slug === widgetSlug);
        if (widget) {
          widget.searchConfigId = searchConfigId;
          widget.widgetConfig = widgetConfig;
        }
        return this.searchWidgetStorage.storeWidgets(storedWidgets);
      }),
    );
  }

  updateRaoWidget(widgetSlug: string, widgetConfig: Widget.RaoWidgetConfiguration) {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        const widget = storedWidgets.find((widget) => widget.slug === widgetSlug);
        if (widget) {
          widget.raoWidgetConfig = widgetConfig;
        }
        return this.searchWidgetStorage.storeWidgets(storedWidgets);
      }),
    );
  }

  renameWidget(slug: string, name: string): Observable<string> {
    return this.modalService.openModal(RenameWidgetDialogComponent, new ModalConfig({ data: { name } })).onClose.pipe(
      filter((newName) => !!newName),
      map((newName) => newName as string),
      switchMap((newName) => this._renameWidget(slug, newName).pipe(map(() => newName))),
    );
  }

  duplicateWidget(widget: Widget.Widget): Observable<string> {
    return this.modalService
      .openModal(DuplicateWidgetDialogComponent, new ModalConfig({ data: { name: widget.name } }))
      .onClose.pipe(
        filter((newName) => !!newName),
        map((newName) => newName as string),
        switchMap((newName) => this._duplicateWidget(widget, newName)),
      );
  }

  deleteWidget(slug: string, name: string) {
    return this.modalService
      .openConfirm({
        title: this.translate.instant('search.widgets.dialog.delete-widget.title', { name }),
        description: 'search.widgets.dialog.delete-widget.description',
        confirmLabel: 'generic.delete',
        isDestructive: true,
      })
      .onClose.pipe(
        filter((confirmed) => !!confirmed),
        switchMap(() => this._deleteWidget(slug)),
      );
  }

  deleteWidgetsForSearchConfig(searchConfigId: string) {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) =>
        this.searchWidgetStorage.storeWidgets(
          storedWidgets.filter((widget) => widget.searchConfigId !== searchConfigId),
        ),
      ),
    );
  }

  private _deleteWidget(slug: string) {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        const widgetIndex = storedWidgets.findIndex((widget) => widget.slug === slug);
        if (widgetIndex > -1) {
          storedWidgets.splice(widgetIndex, 1);
        }
        return this.searchWidgetStorage.storeWidgets(storedWidgets);
      }),
    );
  }

  private _renameWidget(slug: string, newName: string) {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        const widget = storedWidgets.find((widget) => widget.slug === slug);
        if (widget) {
          widget.name = newName;
        }
        return this.searchWidgetStorage.storeWidgets(storedWidgets);
      }),
    );
  }

  private _duplicateWidget(widget: Widget.Widget, newName: string): Observable<string> {
    return this.widgetList.pipe(
      take(1),
      switchMap((storedWidgets) => {
        let slug = STFUtils.generateSlug(newName);
        // if slug already exists in this KB, make it unique
        if (storedWidgets.find((widget) => widget.slug === slug)) {
          slug = `${slug}-${STFUtils.generateRandomSlugSuffix()}`;
        }
        storedWidgets.push({
          ...widget,
          slug,
          name: newName,
          creationDate: new Date().toISOString(),
        });
        return this.searchWidgetStorage.storeWidgets(storedWidgets).pipe(map(() => slug));
      }),
    );
  }
}
