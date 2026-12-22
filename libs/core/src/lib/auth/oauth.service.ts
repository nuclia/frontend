import { inject, Injectable } from '@angular/core';
import { SDKService } from '@progress/pdp-app-core';
import { BehaviorSubject, Observable } from 'rxjs';
import { OAuthConsentData, OAuthLoginData } from '../models';

export type OAuthErrors =
  | 'login_error'
  | 'unknown_login_challenge'
  | 'submit_consent_error'
  | 'unknown_consent_challenge'
  | 'get_consent_error';

const CAME_FROM_KEY = 'SIGNUP_CAME_FROM';
@Injectable({
  providedIn: 'root',
})
export class OAuthService {
  private sdk = inject(SDKService);

  private _cameFrom = new BehaviorSubject<string | undefined>(undefined);
  cameFrom = this._cameFrom.asObservable();

  loginUrl() {
    return `${this.sdk.nuclia.auth.getAuthUrl()}/oauth/login`;
  }

  consentUrl() {
    return `${this.sdk.nuclia.auth.getAuthUrl()}/oauth/consent`;
  }

  getLoginData(challenge: string, user_hint: string | null): Observable<OAuthLoginData> {
    let url = this.loginUrl() + `?login_challenge=${challenge}`;
    if (user_hint) {
      url += `&user_hint=${user_hint}`;
    }
    return this.sdk.nuclia.rest.get<OAuthLoginData>(url);
  }

  getConsentData(challenge: string): Observable<OAuthConsentData> {
    return this.sdk.nuclia.rest.get<OAuthConsentData>(this.consentUrl() + `?consent_challenge=${challenge}`);
  }

  getCameFrom() {
    return this._cameFrom.value || localStorage.getItem(CAME_FROM_KEY) || this.sdk.getOriginForApp('rag');
  }

  setCameFrom(cameFrom: string) {
    this._cameFrom.next(cameFrom);
    localStorage.setItem(CAME_FROM_KEY, cameFrom);
  }
}
