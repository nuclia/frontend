import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { deepEqual, FeaturesService, NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  AccordionBodyDirective,
  AccordionItemComponent,
  ModalConfig,
  OptionModel,
  PaButtonModule,
  PaDropdownModule,
  PaPopupModule,
  PaTextFieldModule,
  PaTogglesModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Widget } from '@nuclia/core';
import { BackButtonComponent, BadgeComponent, SisModalService, SisToastService } from '@nuclia/sistema';
import { combineLatest, filter, forkJoin, map, startWith, Subject, switchMap, take } from 'rxjs';
import { takeUntil, tap } from 'rxjs/operators';
import { WorkflowsService } from '../../../retrieval-agent';
import { SearchConfigurationComponent } from '../../search-configuration';
import { SearchWidgetService } from '../../search-widget.service';
import { EmbedWidgetDialogComponent } from '../dialogs';

type RaoFormGroupControls = {
  workflow: FormControl<string>;
  darkMode: FormControl<'light' | 'dark'>;
};

type RaoFormValue = {
  workflow: string;
  darkMode: 'light' | 'dark';
};

@Component({
  imports: [
    CommonModule,
    ReactiveFormsModule,
    BackButtonComponent,
    TranslatePipe,
    AccordionItemComponent,
    AccordionBodyDirective,
    PaButtonModule,
    PaDropdownModule,
    PaPopupModule,
    PaTextFieldModule,
    PaTogglesModule,
    SearchConfigurationComponent,
    BadgeComponent,
  ],
  templateUrl: './widget-form.component.html',
  styleUrl: './widget-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class WidgetFormComponent implements AfterViewInit, OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private sdk = inject(SDKService);
  private searchWidgetService = inject(SearchWidgetService);
  private translate = inject(TranslateService);
  private toaster = inject(SisToastService);
  private modalService = inject(SisModalService);
  private featureService = inject(FeaturesService);
  private navigationService = inject(NavigationService);
  private workflowsService = inject(WorkflowsService);

  isSpeechEnabled = this.featureService.unstable.speech;

  private unsubscribeAll = new Subject<void>();

  @ViewChild('widgetOptions', { read: AccordionItemComponent }) widgetOptionsItem?: AccordionItemComponent;

  savedWidget?: Widget.Widget;
  currentWidget?: Widget.Widget;
  isNotModified = true;

  form = new FormGroup({
    widgetMode: new FormControl<'page' | 'popup' | 'chat' | 'floating-chat'>('page', { nonNullable: true }),
    darkMode: new FormControl<'light' | 'dark'>('light', { nonNullable: true }),
    customizePlaceholder: new FormControl<boolean>(false, { nonNullable: true }),
    placeholder: new FormControl<string>('', { nonNullable: true, updateOn: 'blur' }),
    customizeChatPlaceholder: new FormControl<boolean>(false, { nonNullable: true }),
    chatPlaceholder: new FormControl<string>('', { nonNullable: true, updateOn: 'blur' }),
    customizeCopyDisclaimer: new FormControl<boolean>(false, { nonNullable: true }),
    copyDisclaimer: new FormControl<string>('', { nonNullable: true, updateOn: 'blur' }),
    customizeNotEnoughDataMessage: new FormControl<boolean>(false, { nonNullable: true }),
    notEnoughDataMessage: new FormControl<string>('', { nonNullable: true, updateOn: 'blur' }),
    hideLogo: new FormControl<boolean>(false, { nonNullable: true }),
    noChatHistory: new FormControl<boolean>(false, { nonNullable: true }),
    persistChatHistory: new FormControl<boolean>(false, { nonNullable: true }),
    permalink: new FormControl<boolean>(false, { nonNullable: true }),
    displaySearchButton: new FormControl<boolean>(false, { nonNullable: true }),
    navigateToLink: new FormControl<boolean>(false, { nonNullable: true }),
    navigateToFile: new FormControl<boolean>(false, { nonNullable: true }),
    navigateToOriginURL: new FormControl<boolean>(false, { nonNullable: true }),
    hideDownload: new FormControl<boolean>(false, { nonNullable: true }),
    openNewTab: new FormControl<boolean>(false, { nonNullable: true }),
    speech: new FormControl<boolean>(false, { nonNullable: true }),
    speechSynthesis: new FormControl<boolean>(false, { nonNullable: true }),
    feedback: new FormControl<Widget.WidgetFeedback>('none', { nonNullable: true }),
    lang: new FormControl<string>('', { nonNullable: true }),
    customizeTextBlocksVisibility: new FormControl<boolean>(false, { nonNullable: true }),
    textBlocksVisibility: new FormControl<'expanded' | 'collapsed'>('expanded', { nonNullable: true }),
    customizeCitationVisibility: new FormControl<boolean>(false, { nonNullable: true }),
    citationVisibility: new FormControl<'expanded' | 'collapsed'>('expanded', { nonNullable: true }),
    hideReset: new FormControl<boolean>(false, { nonNullable: true }),
    // Floating chat options
    fabPosition: new FormControl<'bottom-right' | 'bottom-left'>('bottom-right', { nonNullable: true }),
    fabSize: new FormControl<'small' | 'medium' | 'large'>('medium', { nonNullable: true }),
    fabOffsetBottom: new FormControl<number>(24, { nonNullable: true }),
    fabOffsetSide: new FormControl<number>(24, { nonNullable: true }),
    panelWidth: new FormControl<number>(400, { nonNullable: true }),
    panelHeight: new FormControl<number>(600, { nonNullable: true }),
  });

  raoForm = new FormGroup<RaoFormGroupControls>({
    darkMode: new FormControl<'light' | 'dark'>('light', { nonNullable: true }),
    workflow: new FormControl<string>('default', { nonNullable: true }),
  });

  workflows = this.workflowsService.workflows.pipe(
    map((workflows) =>
      workflows.map((workflow) => new OptionModel({ id: workflow.id, value: workflow.id, label: workflow.name })),
    ),
  );

  widgetFormExpanded = true;

  snippets?: { snippet: string; synchSnippet?: string };
  widgetPreview = this.searchWidgetService.widgetPreview.pipe(
    tap((data) => {
      this.snippets = data;
      this.cdr.markForCheck();
    }),
  );
  configChanges = new Subject<Widget.SearchConfiguration>();

  inArag = this.navigationService.inArag();

  get customizePlaceholderEnabled() {
    return this.form.controls.customizePlaceholder.value;
  }
  get customizeChatPlaceholderEnabled() {
    return this.form.controls.customizeChatPlaceholder.value;
  }
  get customizeCopyDisclaimerEnabled() {
    return this.form.controls.customizeCopyDisclaimer.value;
  }
  get customizeNotEnoughDataEnabled() {
    return this.form.controls.customizeNotEnoughDataMessage.value;
  }
  get darkModeEnabled() {
    return this.form.controls.darkMode.value === 'dark';
  }
  get popupStyleEnabled() {
    return this.form.controls.widgetMode.value === 'popup';
  }
  get chatStyleEnabled() {
    return this.form.controls.widgetMode.value === 'chat';
  }
  get floatingChatStyleEnabled() {
    return this.form.controls.widgetMode.value === 'floating-chat';
  }
  get speechOn() {
    return this.form.controls.speech.value;
  }
  get customizeTextBlocksVisibilityEnabled() {
    return this.form.controls.customizeTextBlocksVisibility.value;
  }
  get customizeCitationVisibilityEnabled() {
    return this.form.controls.customizeCitationVisibility.value;
  }
  get openNewTabControl() {
    return this.form.controls.openNewTab;
  }
  get openNewTabDisabled() {
    return this.openNewTabControl.disabled;
  }

  ngOnInit() {
    this.route.params
      .pipe(
        filter((params) => !!params['slug']),
        map((params) => params['slug'] as string),
      )
      .pipe(
        switchMap((widgetSlug) =>
          forkJoin([this.sdk.currentKb.pipe(take(1)), this.searchWidgetService.widgetList.pipe(take(1))]).pipe(
            map(([kb, widgets]) => ({
              kbId: kb.id,
              widgetSlug,
              widget: widgets.find((widget) => widget.slug === widgetSlug),
            })),
          ),
        ),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe(({ kbId, widget, widgetSlug }) => {
        if (widget) {
          if (widget.searchConfigId) {
            this.searchWidgetService.saveSelectedSearchConfig(kbId, widget.searchConfigId);
          }
          this.initWidget(widget);
        } else {
          this.toaster.error(this.translate.instant('search.widgets.errors.widget-not-found', { widgetSlug }));
          this.router.navigate(['..'], { relativeTo: this.route });
        }
      });

    combineLatest([this.form.valueChanges.pipe(startWith(this.form.getRawValue())), this.configChanges])
      .pipe(takeUntil(this.unsubscribeAll))
      .subscribe(([widgetConfig, searchConfig]) => {
        if (this.currentWidget) {
          this.currentWidget.searchConfigId = searchConfig.id;
          this.currentWidget.widgetConfig = this.form.getRawValue();
        }
        if (!widgetConfig.permalink) {
          this.removeQueryParams();
        }
        this.checkIsModified();
        this.searchWidgetService.generateWidgetSnippet(
          { ...searchConfig, type: 'config' },
          this.form.getRawValue(),
          this.currentWidget?.slug,
          '.widget-preview-container',
        );
      });

    this.raoForm.valueChanges
      .pipe(startWith(this.raoForm.getRawValue()), takeUntil(this.unsubscribeAll))
      .subscribe((rawValue) => {
        const widgetConfig = this.sanitizeRaoWidgetConfig(rawValue as RaoFormValue);
        if (this.currentWidget) {
          this.currentWidget.raoWidgetConfig = widgetConfig;
        }
        this.checkIsModified();
        this.searchWidgetService.generateRaoWidgetSnippet(widgetConfig);
      });

    if (this.speechOn) {
      this.enableSpeechSynthesis();
    } else {
      this.disableSpeechSynthesis();
    }
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.updateWidgetOptionsHeight();
    }, 100);
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
    this.searchWidgetService.resetSearchQuery();
  }

  private initWidget(widget: Widget.Widget) {
    this.savedWidget = widget;
    this.currentWidget = { ...this.savedWidget };
    if (this.currentWidget.widgetConfig) {
      this.form.patchValue(this.currentWidget.widgetConfig);
      this.onWidgetModeChange(this.currentWidget.widgetConfig.widgetMode);
      this.onNavigationChange(this.currentWidget.widgetConfig);
    }
    if (this.currentWidget.raoWidgetConfig) {
      this.raoForm.patchValue(this.currentWidget.raoWidgetConfig);
    }
    this.cdr.detectChanges();
  }

  private sanitizeRaoWidgetConfig(raw: RaoFormValue): Widget.RaoWidgetConfiguration {
    const config: Widget.RaoWidgetConfiguration = {
      workflow: raw.workflow,
    };

    if (raw.darkMode) {
      config.darkMode = raw.darkMode;
    }
    return config;
  }

  updateWidgetOptionsHeight() {
    this.widgetOptionsItem?.updateContentHeight();
  }

  saveChanges() {
    const current = this.currentWidget;
    if (current && ((current.widgetConfig && current.searchConfigId) || current.raoWidgetConfig)) {
      this.inArag
        .pipe(
          take(1),
          switchMap((inArag) =>
            inArag
              ? this.searchWidgetService.updateRaoWidget(current.slug, current.raoWidgetConfig!)
              : this.searchWidgetService.updateWidget(current.slug, current.widgetConfig!, current.searchConfigId!),
          ),
          switchMap(() => this.searchWidgetService.widgetList.pipe(take(1))),
        )
        .subscribe((widgets) => {
          const widget = widgets.find((widget) => widget.slug === current.slug);
          if (widget) {
            this.initWidget(widget);
          }
        });
    }
  }

  embedWidget() {
    if (this.snippets) {
      this.inArag
        .pipe(take(1))
        .subscribe((inArag) =>
          this.modalService.openModal(
            EmbedWidgetDialogComponent,
            new ModalConfig({ dismissable: true, data: { code: this.snippets, hideSync: inArag } }),
          ),
        );
    }
  }

  rename() {
    const current = this.currentWidget;
    if (current) {
      this.searchWidgetService
        .renameWidget(current.slug, current.name)
        .pipe(switchMap(() => this.searchWidgetService.widgetList.pipe(take(1))))
        .subscribe((widgets) => {
          const widget = widgets.find((widget) => widget.slug === current.slug);
          if (widget) {
            this.initWidget(widget);
          }
        });
    }
  }

  duplicateAsNew() {
    if (this.savedWidget) {
      this.searchWidgetService
        .duplicateWidget(this.savedWidget)
        .subscribe((slug) => this.router.navigate(['..', slug], { relativeTo: this.route }));
    }
  }

  delete() {
    if (this.savedWidget) {
      this.searchWidgetService
        .deleteWidget(this.savedWidget.slug, this.savedWidget.name)
        .subscribe(() => this.router.navigate(['..'], { relativeTo: this.route }));
    }
  }

  private removeQueryParams() {
    this.route.queryParams
      .pipe(
        take(1),
        filter((params) => Object.keys(params).length > 0),
      )
      .subscribe(() => this.router.navigate([]));
  }

  private checkIsModified() {
    this.isNotModified =
      this.savedWidget && this.currentWidget ? deepEqual(this.savedWidget, this.currentWidget) : true;
    this.cdr.markForCheck();
  }

  updateSearchConfig(searchConfig: Widget.AnySearchConfiguration) {
    if (searchConfig.type === 'api') {
      return;
    }
    this.configChanges.next(searchConfig);

    this.isNotModified = searchConfig.id === this.savedWidget?.searchConfigId;
    this.cdr.markForCheck();
  }

  onWidgetModeChange(value: string) {
    if (value === 'popup') {
      this.form.controls.darkMode.setValue('light');
    }
    if (value !== 'chat' && value !== 'floating-chat') {
      this.form.controls.persistChatHistory.setValue(false);
      this.form.controls.persistChatHistory.disable();
    } else {
      this.form.controls.persistChatHistory.enable();
    }
    setTimeout(() => {
      this.updateWidgetOptionsHeight();
    });
  }

  onNavigationChange(value: Partial<Widget.WidgetConfiguration>) {
    const config = { ...this.form.getRawValue(), ...value };
    if (!config.navigateToLink && !config.navigateToFile && !config.navigateToOriginURL && !config.permalink) {
      this.openNewTabControl.setValue(false);
      this.openNewTabControl.disable();
    } else {
      this.openNewTabControl.enable();
    }
  }

  enableSpeechSynthesis() {
    this.form.controls.speechSynthesis.enable();
  }

  disableSpeechSynthesis() {
    this.form.controls.speechSynthesis.setValue(false);
    this.form.controls.speechSynthesis.disable();
  }
}
