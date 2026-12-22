import { inject, Injectable } from '@angular/core';
import { SDKService } from '@progress/pdp-app-core';
import { Observable } from 'rxjs';
import { BackendConfigurationService } from '../config';
import {
  RecoverData,
  ResetData,
  ResetResponse,
  SetupData,
  SetupResponse,
  SetUserPreferences,
  SignupData,
  SignupResponse,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class LoginService {
  private sdk = inject(SDKService);
  constructor(
    private config: BackendConfigurationService,
  ) {}

  recover(data: RecoverData, token: string): Observable<ResetResponse> {
    const headers = { 'X-STF-VALIDATION': token };
    return this.sdk.nuclia.rest.post(`${this.sdk.nuclia.auth.getAuthUrl()}/recover`, data, headers);
  }

  reset(data: ResetData, token: string): Observable<ResetResponse> {
    const headers = { 'X-STF-VALIDATION': token };
    return this.sdk.nuclia.rest.post(`${this.sdk.nuclia.auth.getAuthUrl()}/reset`, data, headers);
  }

  setup(data: SetupData, token: string): Observable<SetupResponse> {
    const headers = { 'X-STF-VALIDATION': token };
    return this.sdk.nuclia.rest.post(`${this.sdk.nuclia.auth.getAuthUrl()}/setupuser`, data, headers);
  }

  signup(user: SignupData, token: string, loginChallenge?: string): Observable<SignupResponse> {
    const headers = { 'X-STF-VALIDATION': token };
    const payload = loginChallenge ? { ...user, login_challenge: loginChallenge } : user;
    return this.sdk.nuclia.rest.post(`${this.sdk.nuclia.auth.getAuthUrl()}/signup`, payload, headers);
  }

  setPreferences(data: SetUserPreferences) {
    const url = this.config.getAPIURL() + `/v1/user`;
    return this.sdk.nuclia.rest.patch(url, data);
  }
}
