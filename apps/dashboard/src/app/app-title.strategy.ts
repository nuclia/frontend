import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackendConfigurationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { forkJoin, map, of, switchMap, take } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private sdk = inject(SDKService);
  private backendConfig = inject(BackendConfigurationService);
  constructor(private readonly title: Title) {
    super();
  }

  override updateTitle(routerState: RouterStateSnapshot): void {
    const specificRouteTitle = this.buildTitle(routerState);
    const brandName = this.backendConfig.getBrandName();

    if (specificRouteTitle) {
      return this.title.setTitle(`${brandName} – ${specificRouteTitle}`);
    } else if (routerState.url.includes(`/at`) || routerState.url.includes(`/select/`)) {
      forkJoin([this.sdk.currentAccount.pipe(take(1)), this.sdk.hasKb.pipe(take(1))])
        .pipe(
          switchMap(([account, hasKb]) => {
            const baseTitle = `${brandName} – ${account.title}`;
            return hasKb
              ? this.sdk.currentKb.pipe(
                  take(1),
                  map((kb) => `${baseTitle} – ${kb.title}`),
                )
              : of(baseTitle);
          }),
        )
        .subscribe((title) => this.title.setTitle(title));
    } else {
      this.title.setTitle(brandName);
    }
  }
}
