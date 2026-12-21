import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { AuthService } from './auth.service';

const LOCALSTORAGE_AUTH_KEY = 'JWT_KEY';

export const authGuard = (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const params = new URLSearchParams(window.location.search);
  const signup_token = params.get('signup_token');
  if (signup_token) {
    authService.setSignUpToken(signup_token);
  }
  const isSamlIdpLogin = params.has('saml_ref') && params.has('nonce');
  const isAwsMarketplaceLogin = params.has('aws_marketplace_ref') && params.has('aws_marketplace_nonce');
  const routeHasMagicToken = params.has('token') && !params.has('signup_token');
  if (
    (localStorage.getItem(LOCALSTORAGE_AUTH_KEY) || routeHasMagicToken) &&
    !isSamlIdpLogin &&
    !isAwsMarketplaceLogin
  ) {
    return true;
  }

  // Store the attempted URL for redirecting
  const url: string = state.url.split('?')[0];
  const queryParams = { ...route.queryParams };
  // The signup token is already stored on its own above; keep it out of NEXT_URL_PARAMS.
  // `message` is only meant for the login screen (it still gets it through `queryParams` below).
  const nextParams = { ...queryParams };
  delete nextParams['signup_token'];
  delete nextParams['message'];
  authService.setNextParams(nextParams);
  authService.setNextUrl(url);

  // Navigate to the login page with extras
  router.navigate(['/user/login-redirect'], { queryParams });
  return false;
};

export const redirectToSignUp = () => {
  location.href = 'https://www.progress.com/agentic-rag/free-trial-sign-up';
  return false;
};
