import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { NavigationService, SDKService } from '@flaps/core';
import { catchError, map, of, switchMap } from 'rxjs';

// Kept across the OAuth round trip (same tab, same origin) so a customer without accounts
// can still complete the setup form, without exposing the token in the OAuth state.
const AWS_MARKETPLACE_CUSTOMER_TOKEN_KEY = 'aws_marketplace_customer_token';

export const awsGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const sdk = inject(SDKService);
  const navigation = inject(NavigationService);

  const marketplaceFlow = route.queryParams['aws_marketplace_flow'];
  if (marketplaceFlow === 'setup') {
    const accountId = route.queryParams['aws_marketplace_account_id'];
    if (!accountId) {
      sdk.nuclia.auth.redirectToOAuth({ error: 'aws.invalid_customer_token' });
      return false;
    }
    return sdk.nuclia.db.getAccounts().pipe(
      switchMap((accounts) => {
        const account = accounts.find(({ id }) => id === accountId);
        if (!account) {
          sdk.nuclia.auth.redirectToOAuth({ error: 'aws.invalid_customer_token' });
          return of(false);
        }
        return sdk.setCurrentAccount(account.slug).pipe(map(() => true));
      }),
      catchError(() => {
        sdk.nuclia.auth.redirectToOAuth({ error: 'oops' });
        return of(false);
      }),
    );
  }
  if (marketplaceFlow === 'login') {
    const pendingCustomerToken = sessionStorage.getItem(AWS_MARKETPLACE_CUSTOMER_TOKEN_KEY);
    sessionStorage.removeItem(AWS_MARKETPLACE_CUSTOMER_TOKEN_KEY);
    return sdk.nuclia.db.getAccounts().pipe(
      switchMap((accounts) => {
        if (accounts.length === 0) {
          if (route.queryParams['customer_token']) {
            return of(true);
          }
          if (pendingCustomerToken) {
            return of(
              router.createUrlTree(['/setup_account'], {
                queryParams: { aws_marketplace_flow: 'login', customer_token: pendingCustomerToken },
              }),
            );
          }
          sdk.nuclia.auth.redirectToOAuth({ error: 'aws.invalid_customer_token' });
          return of(false);
        } else if (accounts.length === 1) {
          return of(
            navigation.resolveGuardRedirect(navigation.getAccountManageUrl(accounts[0].slug), {
              withFromApp: true,
            }),
          );
        } else {
          return router.navigate([navigation.getAccountSelectUrl()]);
        }
      }),
    );
  }

  const customerToken = route.queryParams['customer_token'];
  if (customerToken) {
    return sdk.nuclia.rest
      .post<{ auth_ref: string; nonce: string }>(`/marketplace/aws/login`, {
        customer_token: customerToken,
      })
      .pipe(
        catchError((error) =>
          error?.body?.error_code === 'AWS_MP_CUSTOMER_NOT_FOUND' ? of('NOT_FOUND') : of('ERROR'),
        ),
        switchMap((result) => {
          if (typeof result === 'string') {
            if (result === 'NOT_FOUND') {
              return of(true);
            } else {
              sdk.nuclia.auth.redirectToOAuth({ error: 'aws.invalid_customer_token' });
              return of(false);
            }
          } else {
            sessionStorage.setItem(AWS_MARKETPLACE_CUSTOMER_TOKEN_KEY, customerToken);
            sdk.nuclia.auth.redirectToOAuth(
              {
                aws_marketplace_ref: result.auth_ref,
                aws_marketplace_nonce: result.nonce,
                aws_marketplace_flow: 'login',
              },
              { prompt: 'login' },
            );
            return of(false);
          }
        }),
      );
  } else {
    sdk.nuclia.auth.redirectToOAuth({ error: 'aws.missing_customer_token' });
    return of(false);
  }
};
