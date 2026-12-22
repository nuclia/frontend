import { inject, Injectable } from '@angular/core';
import { SDKService } from '@progress/pdp-app-core';
import { AccountBlockingState, AccountLimitsPatchPayload, AccountTypes } from '@nuclia/core';
import { Observable } from 'rxjs';
import { AccountConfigurationPayload, BlockedFeatureFormValues } from './account-ui.models';
import {
  AccountBudget,
  AccountSubscriptionSummary,
  AccountPatchPayload,
  AccountSummary,
  AccountUserType,
  BillingFormula,
  BlockedFeature,
  BlockedFeaturesPayload,
  CloudZeroSubscriptionPayload,
  ExtendedAccount,
  ManagerAccountSubscription,
  ManualSubscriptionPayload,
  PaymentLinkPayload,
  ProductCatalog,
  SearchPrice,
} from './global-account.models';

const ACCOUNTS_ENDPOINT = '/manage/@accounts';
const ACCOUNT_ENDPOINT = '/manage/@account';

@Injectable({
  providedIn: 'root',
})
export class GlobalAccountService {
  private sdk = inject(SDKService);

  getAccounts(): Observable<AccountSummary[]> {
    return this.sdk.nuclia.rest.get<AccountSummary[]>(ACCOUNTS_ENDPOINT);
  }

  getAccount(id: string): Observable<ExtendedAccount> {
    return this.sdk.nuclia.rest.get<ExtendedAccount>(`${ACCOUNT_ENDPOINT}/${id}`);
  }

  updateAccount(id: string, data: Partial<AccountConfigurationPayload>): Observable<void> {
    const payload: AccountPatchPayload = {
      slug: data.slug,
      email: data.email,
      type: data.type,
      trial_expiration_date: data.trialExpirationDate,
      kbs: data.maxKbs,
      memories: data.maxMemories,
      agents: data.maxAgents,
      workflow: data.workflow ?? undefined,
      allow_access_non_enterprise_models: data.allowAccessNonEnterpriseModels,
      allow_access_external_models: data.allowAccessExternalModels,
      labels: data.labels,
      zone_visibility: data.zoneVisibility,
      available_components: data.availableComponents,
    };
    return this.sdk.nuclia.rest.patch(`${ACCOUNT_ENDPOINT}/${id}`, payload);
  }

  updateAccountLimits(id: string, limits: AccountLimitsPatchPayload): Observable<void> {
    return this.sdk.nuclia.rest.patch(`${ACCOUNT_ENDPOINT}/${id}`, { limits });
  }

  deleteAccount(id: string): Observable<void> {
    return this.sdk.nuclia.rest.delete(`${ACCOUNT_ENDPOINT}/${id}`);
  }

  updateBlockedFeatures(id: string, formValue: BlockedFeatureFormValues): Observable<void> {
    const blockedFeatures = Object.entries(formValue).reduce((blockedFeatures, [feature, blocked]) => {
      if (blocked) {
        blockedFeatures.push(<BlockedFeature>feature);
      }
      return blockedFeatures;
    }, [] as BlockedFeature[]);
    const payload: BlockedFeaturesPayload = {
      blocking_state: blockedFeatures.length > 0 ? AccountBlockingState.MANAGER : AccountBlockingState.UNBLOCKED,
      blocked_features: blockedFeatures,
    };
    return this.sdk.nuclia.rest.patch(`${ACCOUNT_ENDPOINT}/${id}/blocking_status`, payload);
  }

  addAccountUser(accountId: string, userId: string): Observable<void> {
    return this.sdk.nuclia.rest.post(`${ACCOUNT_ENDPOINT}/${accountId}`, { id: userId });
  }

  updateAccountUserType(accountId: string, userId: string, newType: AccountUserType): Observable<void> {
    return this.sdk.nuclia.rest.patch(`${ACCOUNT_ENDPOINT}/${accountId}/${userId}`, { type: newType });
  }

  removeAccountUser(accountId: string, userId: string): Observable<void> {
    return this.sdk.nuclia.rest.delete(`${ACCOUNT_ENDPOINT}/${accountId}/${userId}`);
  }

  getSearchPrice(usageType: 'licensed' | 'metered', accountType?: AccountTypes) {
    const params = `usage_type=${usageType}` + (accountType ? `&account_type=${accountType}` : '');
    return this.sdk.nuclia.rest.get<SearchPrice[]>(`/billing/stripe/search_prices?${params}`);
  }
  getSubscriptions(): Observable<AccountSubscriptionSummary[]> {
    return this.sdk.nuclia.rest.get<AccountSubscriptionSummary[]>('/billing/subscriptions');
  }
  getBillingFormulas() {
    return this.sdk.nuclia.rest.get<BillingFormula[]>(`/billing/formula`);
  }
  createPaymentLink(data: PaymentLinkPayload) {
    return this.sdk.nuclia.rest.post<{ id: string; url: string }>(`/billing/stripe/payment_links`, data);
  }

  createCloudZeroSubscription(accountId: string, payload: CloudZeroSubscriptionPayload): Observable<void> {
    return this.sdk.nuclia.rest.put(`/billing/account/${accountId}/cloud_zero/subscription`, payload);
  }

  createManualSubscription(accountId: string, payload: ManualSubscriptionPayload): Observable<void> {
    return this.sdk.nuclia.rest.put(`/billing/account/${accountId}/manual/subscription`, payload);
  }

  getAccountSubscription(accountId: string): Observable<ManagerAccountSubscription> {
    return this.sdk.nuclia.rest.get<ManagerAccountSubscription>(`/billing/account/${accountId}/subscription`);
  }

  patchCloudZeroSubscription(accountId: string, payload: Partial<CloudZeroSubscriptionPayload>): Observable<void> {
    return this.sdk.nuclia.rest.patch<void>(`/billing/account/${accountId}/cloud_zero/subscription`, payload);
  }

  getProductCatalog(): Observable<ProductCatalog> {
    return this.sdk.nuclia.rest.get<ProductCatalog>(`/billing/cloud_zero/product_catalog`);
  }

  patchManualSubscription(accountId: string, payload: Partial<ManualSubscriptionPayload>): Observable<void> {
    return this.sdk.nuclia.rest.patch<void>(`/billing/account/${accountId}/manual/subscription`, payload);
  }

  deleteCloudZeroSubscription(accountId: string): Observable<void> {
    return this.sdk.nuclia.rest.delete(`/billing/account/${accountId}/cloud_zero/subscription`);
  }

  deleteManualSubscription(accountId: string): Observable<void> {
    return this.sdk.nuclia.rest.delete(`/billing/account/${accountId}/manual/subscription`);
  }

  getBudget(accountId: string): Observable<AccountBudget> {
    return this.sdk.nuclia.rest.get<AccountBudget>(`/billing/account/${accountId}/budget`);
  }

  addBudget(accountId: string, budget: AccountBudget): Observable<AccountBudget> {
    return this.sdk.nuclia.rest.post(`/billing/account/${accountId}/budget`, budget);
  }

  patchBudget(accountId: string, budget: AccountBudget): Observable<AccountBudget> {
    return this.sdk.nuclia.rest.patch(`/billing/account/${accountId}/budget`, budget);
  }

  deleteBudget(accountId: string): Observable<void> {
    return this.sdk.nuclia.rest.delete(`/billing/account/${accountId}/budget`);
  }
}
