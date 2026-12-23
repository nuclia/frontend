import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { SelectAccountKbService, UserService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { OAuthService } from '@progress/pdp-auth';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { filter, map, take } from 'rxjs/operators';

export const selectAccountGuard = (route: ActivatedRouteSnapshot) => {
  const selectService: SelectAccountKbService = inject(SelectAccountKbService);
  const router: Router = inject(Router);
  const userService = inject(UserService);
  const sdk = inject(SDKService);
  const oauthService = inject(OAuthService);

  const selectedAccount = route.children[0]?.paramMap.get('account');

  if (selectedAccount) {
    // when loading `/select/{account}` (happens when there is only 1 account and when we reload the KB selection page)
    // set account in state and continue
    return selectService.accounts.pipe(
      switchMap((accounts) => {
        const selectAccount$ = selectService.selectAccount(selectedAccount);
        if (accounts) {
          return selectAccount$;
        } else {
          // on reload, we need to load accounts list
          return selectService.loadAccounts().pipe(switchMap(() => selectAccount$));
        }
      }),
      map(() => true),
    );
  }
  return forkJoin([
    selectService.loadAccounts().pipe(take(1)),
    userService.userInfo.pipe(
      filter((d) => !!d),
      take(1),
    ),
  ]).pipe(
    switchMap(([accounts, userInfo]) => {
      // No accounts
      if (accounts.length === 0) {
        // if the user can create an account, redirect to onboarding
        if (userInfo?.create) {
          const cameFrom = oauthService.getCameFrom();
          if (cameFrom) {
            window.location.href = `${cameFrom}/user/onboarding`;
          } else {
            router.navigate(['/user/onboarding']);
          }
          return of(false);
        } else {
          // no accounts and no create permission, redirect to logout
          sdk.nuclia.auth.logout();
          return of(false);
        }
      } else if (accounts.length === 1) {
        const accountSlug = accounts[0].slug;
        // redirect to kb selection
        return selectService
          .selectAccount(accountSlug)
          .pipe(map(() => router.createUrlTree([`/select/${accountSlug}`])));
      } else {
        // several accounts, we continue to account selection
        return of(true);
      }
    }),
    catchError(() => {
      sdk.nuclia.auth.logout();
      return of(false);
    }),
  );
};
