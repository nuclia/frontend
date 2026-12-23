import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FeaturesService, ZoneService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  ModalRef,
  PaButtonModule,
  PaModalModule,
  PaTextFieldModule,
  PaTogglesModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { InfoCardComponent } from '@nuclia/sistema';
import { combineLatest, map, take } from 'rxjs';

@Component({
  imports: [
    CommonModule,
    InfoCardComponent,
    PaModalModule,
    PaButtonModule,
    PaTextFieldModule,
    PaTogglesModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './create-arag.component.html',
  styleUrl: './create-arag.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateAragComponent {
  private zoneService: ZoneService = inject(ZoneService);
  private sdk = inject(SDKService);
  private features = inject(FeaturesService);

  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    zone: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    hasMemory: new FormControl<boolean>(false, { nonNullable: true }),
  });
  isAragWithMemoryEnabled = this.features.unstable.aragWithMemory;

  // TODO: At the moment we can't use account.current_memories because it returns a wrong value
  numAragsWithMemory = this.sdk.aragListWithMemory.pipe(map((list) => list.length));
  canAddAragsWithMemory = combineLatest([this.sdk.currentAccount, this.numAragsWithMemory]).pipe(
    map(([account, numAragsWithMemory]) => account.max_memories === -1 || account.max_memories > numAragsWithMemory),
  );

  zones = this.zoneService
    .getZones()
    .pipe(map((zones) => [...zones].sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''))));

  constructor(public modal: ModalRef) {
    this.canAddAragsWithMemory.pipe(take(1)).subscribe((canAdd) => {
      if (!canAdd) {
        this.form.controls.hasMemory.disable();
      }
    });
  }

  create() {
    if (this.form.valid) {
      this.modal.close(this.form.getRawValue());
    }
  }
}
