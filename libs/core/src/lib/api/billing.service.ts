import { inject, Injectable } from '@angular/core';
import { AccountTypes, UsageType } from '@nuclia/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  forkJoin,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { FeaturesService } from '../analytics/features.service';
import {
  AccountBudget,
  AccountSubscription,
  AccountTokenBudget,
  AccountUsage,
  AwsAccountSubscription,
  BillingDetails,
  Currency,
  InvoicesList,
  ManualAccountUsage,
  PaymentMethod,
  Prices,
  StripeAccountSubscription,
  StripeCustomer,
  StripeSubscription,
  StripeSubscriptionCancellation,
  StripeSubscriptionCreation,
} from '../models/billing.model';

export const DEFAULT_TRIAL_TOKEN_BUDGET = 20_000;

@Injectable({ providedIn: 'root' })
export class BillingService {
  private sdk = inject(SDKService);
  private _accountSubscriptionCache = new BehaviorSubject<AccountSubscription | null>(null);
  private _accountSubscriptionInit = false;
  private features = inject(FeaturesService);

  type = this.sdk.currentAccount.pipe(map((account) => account.type));
  isDeprecatedAccount = this.type.pipe(map((type) => type.startsWith('stash-')));

  private subscriptionProvider = this.sdk.currentAccount.pipe(
    switchMap((account) => {
      return account.type === 'stash-trial' ? of(null) : this.getSubscription();
    }),
    map((subscription) => subscription?.provider || null),
    shareReplay(1),
  );

  isSubscribedToStripe = this.subscriptionProvider.pipe(map((provider) => provider === 'STRIPE'));
  isSubscribedToAws = this.subscriptionProvider.pipe(map((provider) => provider === 'AWS_MARKETPLACE'));
  isManuallySubscribed = this.subscriptionProvider.pipe(
    map((provider) => provider === 'NO_SUBSCRIPTION' || provider === 'MANUAL' || provider === 'CLOUD_ZERO'),
  );
  private isContextBoxAccount = this.sdk.currentAccount.pipe(
    map((account) => account.workflow === 'cowork' || account.type === 'cowork'),
  );

  isContextBoxActivation = this.isContextBoxAccount.pipe(
    switchMap((isContextBox) => (isContextBox ? this.hasNoSubscription() : of(false))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** Activation page where leaving is not allowed: unpaid Context Box account while the trial is disabled. */
  isContextBoxPaymentRequired = combineLatest([
    this.isContextBoxActivation,
    this.features.unstable.contextBoxNoTrial,
  ]).pipe(map(([activation, noTrial]) => activation && noTrial));

  isInternalAccount: Observable<boolean> = combineLatest([this.subscriptionProvider, this.sdk.currentAccount]).pipe(
    map(([provider, account]) => provider === 'CLOUD_ZERO' && account.type === 'v3growth'),
  );

  getCustomer(): Observable<StripeCustomer | null> {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.rest.get<StripeCustomer>(`/billing/account/${account.id}/customer`)),
      catchError(() => of(null)),
    );
  }

  createCustomer(data: BillingDetails) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.put<StripeCustomer>(`/billing/account/${account.id}/customer`, {
          billing_details: data,
        }),
      ),
    );
  }

  modifyCustomer(data: Partial<BillingDetails>) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.patch<void>(`/billing/account/${account.id}/customer`, {
          billing_details: data,
        }),
      ),
    );
  }

  getStripePublicKey() {
    return this.sdk.nuclia.rest.get<{ public_key: string }>(`/billing/stripe/public`);
  }

  createPaymentMethod(data: { token: string }) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.post<PaymentMethod>(`/billing/account/${account.id}/payment_methods`, data),
      ),
    );
  }

  private hasNoSubscription(): Observable<boolean> {
    return this.hasSubscription().pipe(
      map((subscribed) => !subscribed),
      catchError((error) => {
        console.error('Could not check the account subscription', error);
        return of(false);
      }),
    );
  }

  hasSubscription(): Observable<boolean> {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.rest.get<unknown>(`/billing/account/${account.id}/subscription`)),
      map(() => true),
      catchError((error) => (error.status === 404 ? of(false) : throwError(() => error))),
    );
  }

  getSubscription(fromCache = false): Observable<AccountSubscription | null> {
    if (fromCache && this._accountSubscriptionInit) {
      return this._accountSubscriptionCache.asObservable();
    }

    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.get<AccountSubscription | StripeAccountSubscription>(
          `/billing/account/${account.id}/subscription`,
        ),
      ),
      map((data) => {
        let subscription: AccountSubscription;
        if (Object.hasOwn(data, 'provider')) {
          subscription = data as AccountSubscription;
        } else {
          // Backward compatibility: when there is no provider, it's an old STRIPE subscription
          subscription = {
            provider: 'STRIPE',
            subscription: data,
          } as AccountSubscription;
        }

        this._accountSubscriptionInit = true;
        this._accountSubscriptionCache.next(subscription);
        return subscription;
      }),
      catchError((error) => {
        // 404 status is not considered an error here: it just means the client doesn't have a paid subscription,
        // so we put this result in the cache as well
        if (error.status === 404 && fromCache) {
          this._accountSubscriptionInit = true;
        }
        return of(null);
      }),
    );
  }

  getStripeSubscription(): Observable<StripeAccountSubscription | null> {
    return this.getSubscription().pipe(
      map((data) => {
        if (data?.provider === 'STRIPE') {
          return data.subscription as StripeAccountSubscription;
        } else {
          return null;
        }
      }),
      catchError(() => of(null)),
    );
  }

  getAwsSubscription(): Observable<AwsAccountSubscription | null> {
    return this.getSubscription().pipe(
      map((data) => {
        if (data?.provider === 'AWS_MARKETPLACE') {
          return data.subscription as AwsAccountSubscription;
        } else {
          return null;
        }
      }),
    );
  }

  createSubscription(data: StripeSubscriptionCreation) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.put<StripeSubscription>(`/billing/account/${account.id}/subscription`, data),
      ),
    );
  }

  modifySubscription(data: Partial<AccountBudget>, isAws = false) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.patch<void>(`/billing/account/${account.id}${isAws ? '/aws' : ''}/subscription`, data),
      ),
    );
  }

  cancelSubscription(data: StripeSubscriptionCancellation) {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.post<void>(`/billing/account/${account.id}/subscription/cancel`, data),
      ),
    );
  }

  reactivateSubscription() {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.post<void>(`/billing/account/${account.id}/subscription/reactivate`, undefined),
      ),
    );
  }

  getCurrency(country: string): Observable<Currency> {
    return this.sdk.nuclia.rest
      .get<{ currency: string }>(`/billing/currencies?country=${country}`)
      .pipe(map((res) => res.currency.toUpperCase() as Currency));
  }

  getPrices(currency: Currency): Observable<{ [key in AccountTypes]: Prices }> {
    return this.sdk.nuclia.rest
      .get<{ [key in AccountTypes]: Prices }>(`/billing/tiers?currency=${currency.toLowerCase()}`)
      .pipe(
        map((res) => {
          return Object.keys(res).reduce(
            (acc, key) => {
              const usage = res[key as AccountTypes].usage;
              if (usage.paragraphs && usage.media && usage.training) {
                acc[key as AccountTypes] = {
                  ...res[key as AccountTypes],
                  usage: {
                    ...usage,
                    files: {
                      price: usage.paragraphs.price * 140,
                      threshold: Math.floor(usage.paragraphs.threshold / 140),
                    },
                    media: {
                      price: usage.media.price * 60,
                      threshold: Math.floor(usage.media.threshold / 60),
                    },
                    training: {
                      price: usage.training.price * 60,
                      threshold: Math.floor(usage.training.threshold / 60),
                    },
                  },
                };
              } else {
                acc[key as AccountTypes] = res[key as AccountTypes];
              }

              return acc;
            },
            {} as { [key in AccountTypes]: Prices },
          );
        }),
        catchError(() => of({} as { [key in AccountTypes]: Prices })),
      );
  }

  getAccountUsage(): Observable<AccountUsage> {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.get<AccountUsage>(`/billing/account/${account.id}/current_usage`).pipe(
          switchMap((usage) =>
            this.sdk.nuclia.db.getUsage(account.id, usage.start_billing_date, usage.end_billing_date).pipe(
              map((consumption) => ({
                usage,
                consumption:
                  consumption[0].metrics.find((metric) => metric.name === 'nuclia_tokens_billed')?.value || 0,
              })),
            ),
          ),
        ),
      ),
      map(({ usage, consumption }) => ({
        ...usage,
        currency: usage.currency.toUpperCase() as Currency,
        consumption,
        invoice_items: {
          ...usage.invoice_items,
          ...(usage.invoice_items.media && usage.invoice_items.training
            ? {
                media: {
                  ...usage.invoice_items.media,
                  threshold: Math.floor(usage.invoice_items.media.threshold / 60),
                  current_usage: Math.ceil((usage.invoice_items.media.current_usage / 60) * 10) / 10,
                  over_usage: Math.ceil((usage.invoice_items.media.over_usage / 60) * 10) / 10,
                },
                training: {
                  ...usage.invoice_items.training,
                  threshold: Math.floor(usage.invoice_items.training.threshold / 60),
                  current_usage: Math.ceil((usage.invoice_items.training.current_usage / 60) * 10) / 10,
                  over_usage: Math.ceil((usage.invoice_items.training.over_usage / 60) * 10) / 10,
                },
              }
            : {}),
        },
      })),
    );
  }

  private getAccountTokenBudgetOverride(): Observable<AccountTokenBudget | null> {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.rest.get<AccountTokenBudget>(`/billing/account/${account.id}/budget`)),
      // no override (404) or unauthorized falls back to the default budget
      catchError(() => of(null)),
    );
  }

  //Tokens consumed since the 1st of the current calendar month (00:00 UTC)
  private getCurrentMonthTokenUsage(): Observable<{ used: number; from: string }> {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const from = monthStart.toISOString();
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) => this.sdk.nuclia.db.getUsage(account.id, from)),
      map((usage) => ({
        from,
        used: usage
          .flatMap((point) => point.metrics)
          .filter((metric) => metric.name === UsageType.NUCLIA_TOKENS)
          .reduce((total, metric) => total + metric.value, 0),
      })),
    );
  }

  getTrialTokenUsage(): Observable<{ used: number; limit: number | null; from: string } | null> {
    return combineLatest([
      this.sdk.currentAccount,
      this.isSubscribedToStripe,
      this.isSubscribedToAws,
      this.isManuallySubscribed,
    ]).pipe(
      take(1),
      switchMap(([account, stripe, aws, manual]) => {
        if (!account.trial_expiration_date || stripe || aws || manual) return of(null);

        return combineLatest([this.getCurrentMonthTokenUsage(), this.getAccountTokenBudgetOverride()]).pipe(
          map(([usage, override]) => {
            const limit = override ? override.budget_value : DEFAULT_TRIAL_TOKEN_BUDGET;
            return { ...usage, limit };
          }),
        );
      }),
    );
  }

  /** Token usage summary for non-trial accounts, shown next to the plan name in the topbar.
   * Stripe accounts: usage + plan quota both come from `invoice_items` on the same response
   * (matches the "Billable"/quota columns on the usage table).
   * Others (AWS/manual): usage for the current calendar month + limit from the budget override
   * endpoint (same one used for trial accounts); `null` limit means unlimited. */
  getPlanTokenUsage(): Observable<{ used: number; limit: number | null; from?: string } | null> {
    return this.isSubscribedToStripe.pipe(
      take(1),
      switchMap((stripe) => {
        if (stripe) {
          return this.getAccountUsage().pipe(
            map((usage) => {
              const item = usage.invoice_items['nuclia-tokens'] ?? usage.invoice_items['ai-tokens-used'];
              return { used: item?.current_usage ?? 0, limit: item?.threshold ?? null };
            }),
          );
        }
        return combineLatest([this.getCurrentMonthTokenUsage(), this.getAccountTokenBudgetOverride()]).pipe(
          map(([usage, override]) => ({ ...usage, limit: override?.budget_value ?? null })),
        );
      }),
      catchError(() => of(null)),
    );
  }

  getManualAccountUsage() {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.get<ManualAccountUsage>(`/billing/account/${account.id}/nuclia/current_usage`),
      ),
    );
  }

  getInvoices(limit = 50, lastId?: string): Observable<InvoicesList> {
    return this.sdk.currentAccount.pipe(
      take(1),
      switchMap((account) =>
        this.sdk.nuclia.rest.get<InvoicesList>(
          `/billing/account/${account.id}/invoices?limit=${limit}` + (lastId ? `&starting_after=${lastId}` : ''),
        ),
      ),
    );
  }

  saveBudget(budget: Partial<AccountBudget>) {
    return combineLatest([this.isSubscribedToAws, this.isSubscribedToStripe]).pipe(
      take(1),
      switchMap(([isAws, isStripe]) =>
        this.modifySubscription(budget, isAws).pipe(
          switchMap(() =>
            budget !== null && isStripe
              ? forkJoin([
                  this.getAccountUsage().pipe(map((usage) => usage.over_cost)),
                  this.getSubscription().pipe(
                    map((subscription) => subscription?.subscription?.on_demand_budget || null),
                  ),
                ]).pipe(map(([cost, budget]) => ({ budgetBelowTotal: (budget || 0) < cost })))
              : of({ budgetBelowTotal: false }),
          ),
        ),
      ),
    );
  }
}
