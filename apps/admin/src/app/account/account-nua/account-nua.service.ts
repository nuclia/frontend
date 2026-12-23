import { inject, Injectable } from '@angular/core';
import { BehaviorSubject, switchMap, take } from 'rxjs';
import { SDKService } from '@progress/pdp-app-core';
import { NUAClientEditPayload, NUAClientPayload } from '@nuclia/core';

@Injectable({ providedIn: 'root' })
export class AccountNUAService {
  private sdk = inject(SDKService);
  private account = this.sdk.currentAccount;

  private onUpdate = new BehaviorSubject<void>(undefined);

  clients = this.onUpdate.pipe(
    switchMap(() => this.account),
    switchMap((account) => this.sdk.nuclia.db.getNUAClients(account.id)),
  );

  updateClients() {
    this.onUpdate.next();
  }

  createClient(payload: NUAClientPayload, zone: string) {
    return this.account.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.db.createNUAClient(account.id, payload, zone)),
    );
  }

  editClient(internalId: string, payload: NUAClientEditPayload, zone: string) {
    return this.account.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.db.editNUAClient(account.id, internalId, payload, zone)),
    );
  }

  renewClient(internalId: string, zone: string) {
    return this.account.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.db.renewNUAClient(account.id, internalId, zone)),
    );
  }

  deleteClient(internalId: string, zone: string) {
    return this.account.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.db.deleteNUAClient(account.id, internalId, zone)),
    );
  }
}
