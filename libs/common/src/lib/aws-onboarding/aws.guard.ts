import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { inject } from '@angular/core';
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { AuthTokens } from '@nuclia/core';
import { catchError, map, Observable, of, switchMap } from 'rxjs';

// Kept across the OAuth round trip (same tab, same origin) so a customer without accounts
// can still complete the setup form, without exposing the token in the OAuth state.
const AWS_MARKETPLACE_CUSTOMER_TOKEN_KEY = 'aws_marketplace_customer_token';

export const awsGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const sdk = inject(SDKService);
  const navigation = inject(NavigationService);

  const redirectByAccounts = (onNoAccount: () => Observable<boolean | UrlTree>) =>
    sdk.nuclia.db.getAccounts().pipe(
      switchMap((accounts) => {
        if (accounts.length === 0) {
          return onNoAccount();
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
    return redirectByAccounts(() => {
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
    });
  }

  const customerToken = route.queryParams['customer_token'];
  if (customerToken) {
    return sdk.nuclia.rest
      .post<{ auth_ref: string; nonce: string } | AuthTokens>(`/marketplace/aws/login`, {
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
          } else if ('access_token' in result) {
            // Legacy accounting response, kept until every accounting deployment returns an OAuth login reference.
            sdk.nuclia.auth.authenticate(result);
            return redirectByAccounts(() => of(true));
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
