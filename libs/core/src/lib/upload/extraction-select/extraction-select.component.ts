import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { PaIconModule, PaPopupModule, PaTextFieldModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { InfoCardComponent } from '@nuclia/sistema';
import { SDKService } from '@progress/pdp-app-core';
import { shareReplay, switchMap, take } from 'rxjs';

@Component({
  selector: 'app-extraction-select',
  templateUrl: './extraction-select.component.html',
  styleUrls: ['./extraction-select.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    InfoCardComponent,
    PaIconModule,
    PaPopupModule,
    PaTogglesModule,
    PaTextFieldModule,
    TranslatePipe,
  ],
})
export class ExtractionSelectComponent<T> {
  sdk = inject(SDKService);
  enabled = false;

  private _extractConfig: string | undefined;
  @Input() set extractConfig(value: string | undefined) {
    this._extractConfig = value;
    if (value) {
      this.enabled = true;
    }
  }
  get extractConfig() {
    return this._extractConfig;
  }

  private _splitConfig: string | undefined;
  @Input() set splitConfig(value: string | undefined) {
    this._splitConfig = value;
    if (value) {
      this.enabled = true;
    }
  }
  get splitConfig() {
    return this._splitConfig;
  }
  @Input() onlyExtract = false;
  @Output() extractConfigChange = new EventEmitter<string | undefined>();
  @Output() splitConfigChange = new EventEmitter<string | undefined>();
  @Output() heightChange = new EventEmitter<void>();

  extractStrategies = this.sdk.currentKb.pipe(
    take(1),
    switchMap((kb) => kb.getExtractStrategies()),
    shareReplay(1),
  );
  splitStrategies = this.sdk.currentKb.pipe(
    take(1),
    switchMap((kb) => kb.getSplitStrategies()),
    shareReplay(1),
  );

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.extractConfigChange.emit(undefined);
      this.splitConfigChange.emit(undefined);
    }
    this.heightChange.emit();
  }

  selectExtractConfig(id: string) {
    if (this.extractConfig !== id) {
      this.extractConfigChange.emit(id);
      this.heightChange.emit();
    }
  }

  selectSplitConfig(id: string) {
    if (this.splitConfig !== id) {
      this.splitConfigChange.emit(id);
      this.heightChange.emit();
    }
  }
}
