import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { inject } from '@angular/core';
import { catchError, of, switchMap } from 'rxjs';

export const setAccountGuard = (route: ActivatedRouteSnapshot) => {
  const sdk: SDKService = inject(SDKService);
  const router: Router = inject(Router);
  const navigation: NavigationService = inject(NavigationService);

  const accountSlug = route.paramMap.get('account');
  if (!accountSlug) {
    return of(router.createUrlTree(['/select']));
  }

  return sdk.setCurrentAccount(accountSlug).pipe(
    switchMap((account) => {
      sdk.nuclia.options.accountId = account.id;
      navigation.setContextBoxMode(account.workflow === 'cowork');
      return of(true);
    }),
    catchError(() => of(router.createUrlTree([navigation.getAccountSelectUrl()]))),
  );
};
