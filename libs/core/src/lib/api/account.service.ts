import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AccountTypes } from '@nuclia/core';
import { SDKService } from '@progress/pdp-app-core';
import { catchError, map, Observable, of } from 'rxjs';
import { AccountTypeDefaults } from '../models';
import { ZoneService } from './zone.service';

@Injectable({
  providedIn: 'root',
})
export class AccountService {
  private sdk = inject(SDKService);
  private zoneService = inject(ZoneService);

  isRagAccount$ = this.zoneService
    .getZones()
    .pipe(
      map((zones) =>
        zones.some((zone) => zone.components?.some((component) => component.name === 'rag' && component.available)),
      ),
    );
  isRagAccount = toSignal(this.isRagAccount$);

  getAccountTypes(): Observable<{ [key in AccountTypes]: AccountTypeDefaults }> {
    return this.sdk.nuclia.rest
      .get<{ [key in AccountTypes]: AccountTypeDefaults }>(`/configuration/account_types`)
      .pipe(catchError(() => of({} as { [key in AccountTypes]: AccountTypeDefaults })));
  }
}
