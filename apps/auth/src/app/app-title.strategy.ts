import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackendConfigurationService } from '@flaps/core';

@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private backendConfig = inject(BackendConfigurationService);
  constructor(private readonly title: Title) {
    super();
  }

  override updateTitle(routerState: RouterStateSnapshot): void {
    const specificRouteTitle = this.buildTitle(routerState);
    const brandName = this.backendConfig.getBrandName();
    this.title.setTitle(specificRouteTitle ? `${brandName} – ${specificRouteTitle}` : brandName);
  }
}
