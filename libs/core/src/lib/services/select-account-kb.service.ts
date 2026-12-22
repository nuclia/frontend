import { inject, Inject, Injectable } from '@angular/core';
import { Account } from '@nuclia/core';
import { SDKService } from '@progress/pdp-app-core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { StaticEnvironmentConfiguration } from '../config';

@Injectable({
  providedIn: 'root',
})
export class SelectAccountKbService {
  private sdk = inject(SDKService);
  private readonly accountsSubject = new BehaviorSubject<Account[] | null>(null);

  readonly accounts = this.accountsSubject.asObservable();

  constructor(
    @Inject('staticEnvironmentConfiguration') private environment: StaticEnvironmentConfiguration,
  ) {}

  loadAccounts(): Observable<Account[]> {
    const loadAccountRequest: Observable<Account[]> = this.sdk.nuclia.db.getAccounts();
    return loadAccountRequest.pipe(tap((accounts) => this.accountsSubject.next(accounts)));
  }

  selectAccount(accountSlug: string) {
    return this.sdk.setCurrentAccount(accountSlug);
  }
}
