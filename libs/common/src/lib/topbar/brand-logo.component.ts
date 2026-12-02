import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, Input } from '@angular/core';
import { Router } from '@angular/router';
import { AccountEntryContextService, BrandService, NavigationService, SDKService } from '@flaps/core';
import { combineLatest, map, of, switchMap, take } from 'rxjs';

@Component({
  selector: 'stf-brand-logo',
  templateUrl: './brand-logo.component.html',
  styleUrls: ['./brand-logo.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncPipe],
})
export class BrandLogoComponent {
  @Input() sidebar = false;

  private brandService = inject(BrandService);
  private entryContext = inject(AccountEntryContextService);
  private navigationService = inject(NavigationService);
  private router = inject(Router);
  private sdk = inject(SDKService);

  brandName = this.brandService.brandName;
  logoPath = combineLatest([this.navigationService.contextBoxMode, this.brandService.logoPath]).pipe(
    map(([isCowork, logoPath]) => (isCowork ? 'assets/logos/logo-context-box.svg' : logoPath)),
  );

  goToHome(): void {
    if (this.navigationService.inAdminApp) {
      this.navigationService.navigateExternal(this.entryContext.getReturnUrl());
      return;
    }

    const contextBoxHomeUrl$ = this.sdk.isKbLoaded
      ? this.navigationService.kbUrl
      : of(this.navigationService.getAccountSelectUrl());

    this.navigationService.contextBoxMode
      .pipe(
        take(1),
        switchMap((contextBoxMode) => (contextBoxMode ? contextBoxHomeUrl$ : this.navigationService.homeUrl)),
        take(1),
      )
      .subscribe((url) => this.router.navigate([url]));
  }
}
