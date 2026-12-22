import { inject, Injectable } from '@angular/core';
import { BackendConfigurationService, SDKService } from '@progress/pdp-app-core';
import { SetUserPreferences } from '../models';

@Injectable({
  providedIn: 'root',
})
export class LoginService {
  private sdk = inject(SDKService);
  private config = inject(BackendConfigurationService);

  setPreferences(data: SetUserPreferences) {
    const url = this.config.getAPIURL() + `/v1/user`;
    return this.sdk.nuclia.rest.patch(url, data);
  }
}
