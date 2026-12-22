import { APP_BASE_HREF, AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, ViewEncapsulation } from '@angular/core';
import { BackendConfigurationService } from '@progress/pdp-app-core';

@Component({
  selector: 'app-page-not-found',
  templateUrl: './page-not-found.component.html',
  styleUrls: ['./page-not-found.component.scss'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [AsyncPipe],
})
export class PageNotFoundComponent {
  baseHref = inject(APP_BASE_HREF, { optional: true }) || '/';
  private backendConfig = inject(BackendConfigurationService);

  logoPath = this.backendConfig.getLogoPath();
  brandName = this.backendConfig.getBrandName();
}
