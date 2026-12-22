import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { UserKeysComponent, UserKeysForm } from '@flaps/common';
import { SDKService } from '@progress/pdp-app-core';
import { OptionModel, PaButtonModule, PaTextFieldModule } from '@guillotinaweb/pastanaga-angular';
import { convertEnumProperties, ModelType } from '@nuclia/core';
import { SisToastService } from '@nuclia/sistema';
import { combineLatest, filter, forkJoin, map, shareReplay, Subject, switchMap, take, takeUntil, tap } from 'rxjs';
import { ZoneService } from '../../../../manage-zones/zone.service';
import { ManagerStore } from '../../../../manager.store';
import { RegionalAccountService } from '../../../regional-account.service';

@Component({
  imports: [CommonModule, PaButtonModule, PaTextFieldModule, ReactiveFormsModule, UserKeysComponent],
  templateUrl: './add-model.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddModelComponent implements OnInit, OnDestroy {
  private sdk = inject(SDKService);
  unsubscribeAll = new Subject<void>();

  modelForm = new FormGroup({
    description: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    model_types: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    location: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[^:\s]+:[^:\s]+$/)],
    }),
    zone: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
  });

  modelTypes = Object.values(ModelType).map((value) => new OptionModel({ id: value, value, label: value }));
  zones = this.zoneService.getZoneDict().pipe(
    map((zones) =>
      Object.values(zones).map((zone) => new OptionModel({ id: zone.slug, value: zone.slug, label: zone.title })),
    ),
    tap((options) => {
      if (!this.zoneControl.value) this.zoneControl.patchValue(options[0].value);
    }),
  );
  schema = this.zoneService.getZoneDict().pipe(
    switchMap((zones) =>
      this.sdk.nuclia.db.getLearningSchema(this.store.getAccountId() || '', Object.values(zones)[0].slug),
    ),
    shareReplay(1),
  );
  openaiCompat = this.schema.pipe(
    map((schema) => schema['generative_model']?.options?.find((model) => model.value === 'openai-compatible')),
  );
  isSaving = false;
  addModel = true;
  modelId?: string;
  userKeysForm?: UserKeysForm;

  get zoneControl() {
    return this.modelForm.controls.zone;
  }

  get name() {
    return this.modelForm.controls.description.value;
  }

  get pristine() {
    return this.modelForm.pristine && this.userKeysForm?.pristine;
  }

  get invalid() {
    return this.modelForm.invalid || this.userKeysForm?.invalid;
  }

  constructor(
    private store: ManagerStore,
    private regionalService: RegionalAccountService,
    private zoneService: ZoneService,
    private toast: SisToastService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    combineLatest([
      this.store.accountDetails.pipe(filter((accountDetails) => !!accountDetails)),
      this.route.params.pipe(map((params) => params['modelId'])),
      this.route.params.pipe(map((params) => params['zoneSlug'])),
    ])
      .pipe(
        takeUntil(this.unsubscribeAll),
        filter(([, modelId]) => !!modelId),
        tap(([, modelId]) => (this.modelId = modelId)),
        switchMap(([account, modelId, zoneSlug]) =>
          forkJoin([
            this.sdk.nuclia.db.getModel(modelId, account.id, zoneSlug),
            this.sdk.nuclia.db.getModels(account.id, zoneSlug),
            this.schema.pipe(take(1)),
          ]),
        ),
      )
      .subscribe(([model, models, schema]) => {
        this.addModel = false;
        const { model_types, openai_compat: rawOpenaiCompat, ...values } = model;
        let openai_compat = rawOpenaiCompat;
        const description = models.find((item) => item.model_id === model.model_id)?.title || '';
        this.modelForm.patchValue({
          ...values,
          description,
          location: values.location || undefined,
          model_types: (model_types || []).join(','),
        });

        if (openai_compat) {
          const openaiCompatSchema = schema?.['user_keys']?.schemas?.['openai_compat'];
          if (openaiCompatSchema) {
            openai_compat = convertEnumProperties(openai_compat, openaiCompatSchema);
          }
        }

        setTimeout(() => {
          // Wait for the userKeysForm to be ready
          this.userKeysForm?.controls.enabled?.patchValue(!!openai_compat);
          this.userKeysForm?.controls.user_keys?.patchValue(openai_compat);
        });
      });
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }

  save() {
    this.isSaving = true;
    this.cdr.markForCheck();
    const { zone, model_types, ...formValues } = this.modelForm.getRawValue();
    const userKeys = this.userKeysForm?.getRawValue();
    const openai_compat = userKeys?.enabled ? userKeys.user_keys : null;
    const payload = {
      ...formValues,
      model_types: model_types.split(',') as ModelType[],
      openai_compat,
    };
    const accountId = this.store.getAccountId();
    if (accountId) {
      const request = this.addModel
        ? this.regionalService.createModel(payload, accountId, zone)
        : this.regionalService.updateModel(payload, this.modelId || '', accountId, zone);
      request.subscribe({
        next: () => {
          this.router.navigate([`/accounts/${accountId}/models`]);
        },
        error: () => {
          this.toast.error(`${this.addModel ? 'Adding' : 'Updating'} model failed`);
          this.isSaving = false;
          this.cdr.markForCheck();
        },
      });
    }
  }
}
