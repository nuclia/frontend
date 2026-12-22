import { inject, Injectable } from '@angular/core';
import {
  AccountSubscription,
  AccountTypeDefaults,
  AccountService as CoreAccountService,
  SubscriptionProvider,
} from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { AccountLimitsPatchPayload, AccountTypes, NucliaTokensMetric } from '@nuclia/core';
import { forkJoin, map, Observable, of, shareReplay, switchMap, take, tap, throwError } from 'rxjs';
import { ManagerStore } from '../manager.store';
import {
  AccountConfigurationPayload,
  AccountDetails,
  AccountSummary,
  AccountUser,
  BlockedFeatureFormValues,
  KbCounters,
  KbDetails,
  KbSummary,
  ProjectDetails,
} from './account-ui.models';
import { AccountUserType, KbRoles } from './global-account.models';
import { GlobalAccountService } from './global-account.service';
import { RegionalAccountService } from './regional-account.service';

@Injectable({
  providedIn: 'root',
})
export class AccountService {
  private sdk = inject(SDKService);
  private coreAccountService = inject(CoreAccountService);
  private globalService = inject(GlobalAccountService);
  private regionalService = inject(RegionalAccountService);
  private store = inject(ManagerStore);

  private _accountTypes = this.coreAccountService.getAccountTypes().pipe(shareReplay(1));

  getDefaultLimits(accountType: AccountTypes): Observable<AccountTypeDefaults> {
    return this._accountTypes.pipe(map((accountTypes) => accountTypes[accountType]));
  }

  /**
   * Get account list.
   * Same endpoint for both systems.
   */
  getAccounts(): Observable<AccountSummary[]> {
    return this.sdk.nuclia.rest.get<AccountSummary[]>('/manage/@accounts');
  }

  /**
   * Get account details and set `AccountDetails` and `KbList` in store.
   */
  loadAccountDetails(accountId: string): Observable<AccountDetails> {
    this.store.setKbList([]);
    this.store.setAccountDetails(null);
    this.store.setBlockedFeatures([]);
    return this.regionalService.getAccount(accountId).pipe(
      switchMap((account) => {
        const accountDetails = this.regionalService.mapAccountToDetails(account);
        this.store.setAccountDetails(accountDetails);
        this.store.setBlockedFeatures(account.blocked_features);
        return forkJoin([
          this.regionalService.getKbList(account.slug).pipe(map((kbList) => this.store.setKbList(kbList))),
          this.regionalService.getProjects(account.id).pipe(map((projects) => this.store.setProjectList(projects))),
        ]).pipe(map(() => accountDetails));
      }),
    );
  }

  /**
   * Load counters for all the KB listed
   */
  loadKbCounters(kbList: KbSummary[]): Observable<KbCounters> {
    return this.regionalService.loadKbCounters(kbList);
  }

  /**
   * Update account configuration and update the store accordingly
   * Stays global
   */
  updateAccount(accountId: string, data: Partial<AccountConfigurationPayload>): Observable<AccountDetails> {
    return this.globalService.updateAccount(accountId, data).pipe(switchMap(() => this.loadAccountDetails(accountId)));
  }

  /**
   * Update account limits and update the store accordingly
   * Stays global
   */
  updateAccountLimits(accountId: string, limits: AccountLimitsPatchPayload): Observable<AccountDetails> {
    return this.globalService
      .updateAccountLimits(accountId, limits)
      .pipe(switchMap(() => this.loadAccountDetails(accountId)));
  }

  /**
   * Update blocked features of an account and update the store accordingly
   * Stays global
   */
  updateBlockedFeatures(accountId: string, formValue: BlockedFeatureFormValues): Observable<AccountDetails> {
    return this.globalService
      .updateBlockedFeatures(accountId, formValue)
      .pipe(switchMap(() => this.loadAccountDetails(accountId)));
  }

  /**
   * Load KB details
   */
  loadKb(kbSummary: KbSummary): Observable<KbDetails> {
    return this.store.accountDetails.pipe(
      take(1),
      switchMap((accountDetails) =>
        accountDetails ? of(accountDetails) : this.loadAccountDetails(kbSummary.accountId),
      ),
      switchMap((accountDetails) => this.regionalService.getKbDetails(kbSummary, accountDetails)),
      map((kbDetails) => {
        this.store.setKbDetails(kbDetails);
        return kbDetails;
      }),
    );
  }

  /**
   * Update KB slug and/or title and/or prewarm_enabled and update the store accordingly
   */
  updateKb(
    kbSummary: KbSummary,
    data: { slug?: string; title?: string; prewarm_enabled?: boolean },
  ): Observable<KbDetails> {
    return this.regionalService.updateKb(kbSummary, data).pipe(
      tap(() => console.log(`update kb done`)),
      switchMap(() =>
        // load Account Details to update the kb list on the navigation panel
        forkJoin([this.loadAccountDetails(kbSummary.accountId).pipe(take(1)), this.loadKb(kbSummary).pipe(take(1))]),
      ),
      map(([, kbDetails]) => kbDetails),
    );
  }

  /**
   * Add user to a KB and update the store accordingly
   */
  addKbUser(kbSummary: KbSummary, userId: string): Observable<KbDetails> {
    return this.regionalService
      .updateKbUsers(kbSummary, { add: [{ id: userId, role: 'SMEMBER' }], update: [], delete: [] })
      .pipe(switchMap(() => this.loadKb(kbSummary)));
  }

  /**
   * Update user role on a KB and update the store accordingly
   */
  updateKbUser(kbSummary: KbSummary, userId: string, newRole: KbRoles): Observable<KbDetails> {
    return this.regionalService
      .updateKbUsers(kbSummary, { add: [], update: [{ id: userId, role: newRole }], delete: [] })
      .pipe(switchMap(() => this.loadKb(kbSummary)));
  }

  /**
   * Remove user from a KB and update the store accordingly
   */
  removeKbUser(kbSummary: KbSummary, userId: string): Observable<KbDetails> {
    return this.regionalService
      .updateKbUsers(kbSummary, { add: [], update: [], delete: [userId] })
      .pipe(switchMap(() => this.loadKb(kbSummary)));
  }

  /**
   * Load account users and add them to the store
   */
  loadAccountUsers(accountId: string): Observable<AccountUser[]> {
    return this.regionalService.getAccount(accountId).pipe(
      map((account) => {
        const users = this.regionalService.mapExtendedAccountToUsers(account);
        this.store.setAccountUsers(users);
        return users;
      }),
    );
  }

  /**
   * Add user to the account
   * Stays global
   */
  addAccountUser(accountId: string, userId: string): Observable<AccountUser[]> {
    return this.globalService.addAccountUser(accountId, userId).pipe(switchMap(() => this.loadAccountUsers(accountId)));
  }

  /**
   * Remove user from the account
   * Stays global
   */
  removeAccountUser(accountId: string, userId: string): Observable<AccountUser[]> {
    return this.globalService
      .removeAccountUser(accountId, userId)
      .pipe(switchMap(() => this.loadAccountUsers(accountId)));
  }

  /**
   * Update account user type
   * Stays global
   */
  updateAccountUserType(accountId: string, userId: string, newType: AccountUserType): Observable<AccountUser[]> {
    return this.globalService
      .updateAccountUserType(accountId, userId, newType)
      .pipe(switchMap(() => this.loadAccountUsers(accountId)));
  }

  /**
   * Delete account
   * Stays global
   */
  deleteAccount(accountId: string): Observable<void> {
    return this.globalService.deleteAccount(accountId);
  }

  /**
   * Load project details
   */
  loadProject(accountId: string, projectId: string, zoneId: string): Observable<ProjectDetails> {
    return this.regionalService.getProject(accountId, projectId, zoneId).pipe(
      tap((project) => {
        this.store.setProjectDetails(project);
      }),
    );
  }

  /**
   * Update project and update the store accordingly
   */
  updateProject(
    accountId: string,
    projectId: string,
    zoneId: string,
    data: { name: string; description?: string },
  ): Observable<ProjectDetails> {
    return this.regionalService.updateProject(accountId, projectId, zoneId, data).pipe(
      switchMap(() =>
        // load Account Details to update the kb list on the navigation panel
        forkJoin([this.loadAccountDetails(accountId), this.loadProject(accountId, projectId, zoneId)]),
      ),
      map(([, projectDetails]) => projectDetails),
    );
  }

  /**
   * Load Nuclia tokens consumption
   * @param accountId
   * @param from
   * @param to
   * @param kbId
   */
  loadTokenConsumption(
    accountId: string,
    from: string,
    to?: string,
    kbId?: string,
  ): Observable<NucliaTokensMetric | null> {
    return this.sdk.nuclia.db.getUsage(accountId, from, to, kbId).pipe(
      map((usage) => {
        if (usage.length === 0) {
          return null;
        }
        const nucliaTokensPoint = usage[0].metrics.find((metric) => metric.name === 'nuclia_tokens');
        if (!nucliaTokensPoint) {
          console.warn(`No nuclia_tokens found in the response`, usage);
          throwError(() => 'No nuclia_tokens found in the response');
        }
        return nucliaTokensPoint as NucliaTokensMetric;
      }),
    );
  }

  /**
   * Load account models and add them to the store
   */
  loadAccountModels(accountId: string) {
    return this.regionalService.getModelsPerZone(accountId).pipe(
      map((models) => {
        this.store.setAccountModels(models);
        return models;
      }),
    );
  }

  getSubscription(accountId: string): Observable<AccountSubscription> {
    return this.sdk.nuclia.rest.get<AccountSubscription>(`/billing/account/${accountId}/subscription`);
  }

  setFreeTokens(
    accountId: string,
    provider: SubscriptionProvider,
    free_tokens_per_billing_cycle: number,
  ): Observable<void> {
    let providerStr;
    if (provider === 'STRIPE') {
      providerStr = 'stripe';
    } else if (provider === 'AWS_MARKETPLACE') {
      providerStr = 'aws';
    } else if (provider === 'MANUAL') {
      providerStr = 'manual';
    } else {
      throw new Error('Invalid provider for setting free tokens');
    }
    const endpoint = `/billing/account/${accountId}/${providerStr}/subscription`;
    return this.sdk.nuclia.rest.patch<void>(endpoint, { free_tokens_per_billing_cycle });
  }

  publishKb(kbSummary: KbSummary, publish: boolean): Observable<unknown> {
    return this.regionalService.publishKb(kbSummary, publish);
  }
}
