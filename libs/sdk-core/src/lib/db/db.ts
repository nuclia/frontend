import {
  catchError,
  concatMap,
  defer,
  forkJoin,
  from,
  map,
  Observable,
  of,
  retry,
  RetryConfig,
  switchMap,
  take,
  throwError,
  timeout,
  timer,
} from 'rxjs';
import {
  AccountUsersPayload,
  FullAccountUser,
  IDb,
  INuclia,
  InviteAccountUserPayload,
  PendingInvitation,
} from '../models';
import {
  Account,
  AccountCreation,
  AccountModification,
  AccountStatus,
  CustomModel,
  CustomModelItem,
  improveSchemaNames,
  KbIndex,
  KnowledgeBoxMode,
  LearningConfigurations,
  ModelConfiguration,
  ModelConfigurationCreation,
  ModelConfigurationItem,
  normalizeSchemaProperty,
  NUAClient,
  NUAClientEditPayload,
  NUAClientPayload,
  NUAClientResponse,
  NuaGuardPolicy,
  NuaGuardPolicyPayload,
  NuaGuardPolicyResponse,
  PredictedToken,
  ProcessingPullResponse,
  ProcessingPushResponse,
  Project,
  ProjectCreation,
  Projects,
  QueryInfo,
  SignUpInfo,
  UsageAggregation,
  UsagePoint,
  Welcome,
} from './db.models';
import type {
  EventList,
  IKnowledgeBoxBase,
  IKnowledgeBoxItem,
  IKnowledgeBoxStandalone,
  KnowledgeBoxCreation,
} from './kb';
import { IStandaloneKb, WritableKnowledgeBox } from './kb';
import { IRetrievalAgentBase, IRetrievalAgentItem, RetrievalAgent, RetrievalAgentCreation } from './retrieval-agent';
import { FileWithMetadata, uploadToProcess } from './upload';

/** Allows you to access Nuclia accounts and/or Nuclia Knowledge Boxes. */
export class Db implements IDb {
  private nuclia: INuclia;

  public constructor(nuclia: INuclia) {
    this.nuclia = nuclia;
  }

  /** Returns a list of all the accounts which are accessible for the current authenticated user. */
  getAccounts(): Observable<Account[]> {
    return this.nuclia.rest.get<Account[]>('/accounts');
  }

  /**
   * Returns a list of all the KB indexes (account id, kb id, zone id) for the provided account slug.
   * @param accountSlug
   */
  getKbIndexes(accountSlug: string): Observable<KbIndex[]> {
    return this.nuclia.rest.get<KbIndex[]>(`/account/${accountSlug}/index/kbs`);
  }

  /** Creates a new account. */
  createAccount(account: AccountCreation): Observable<Account> {
    return this.nuclia.rest.post<Account>('/accounts', account);
  }

  /**
   * Modifies account properties.
   *
   * Example:
    ```ts
    nuclia.db.modifyAccount('my-account', { title: 'My account' }).subscribe({
      next: () => {
        console.log('account modified');
      },
      error: (error) => {
        console.error(error);
      },
    });
    ```
  */
  modifyAccount(accountSlug: string, data: AccountModification): Observable<void> {
    return this.nuclia.rest.patch<void>(`/account/${accountSlug}`, data);
  }

  /** Deletes an account. Optionally pass an OTP code (from email verification) via the x-otp-email header. */
  deleteAccount(accountSlug: string, otpCode?: string): Observable<void> {
    const headers = otpCode ? { 'x-otp-email': otpCode } : undefined;
    return this.nuclia.rest.delete(`/account/${accountSlug}`, headers);
  }

  /**
   * Returns account status.
   *
   * Example:
    ```ts
    nuclia.db
      .getAccountStatus('my-account')
      .pipe(filter((status) => status.available))
      .subscribe((status) => {
        console.log('account ready');
      });
    ```
   */
  getAccountStatus(accountSlug: string): Observable<AccountStatus> {
    return this.nuclia.rest.get<AccountStatus>(`/account/${accountSlug}/status`);
  }

  /**
   * Returns user information.
   *
   * Example:
    ```ts
    nuclia.db.getWelcome().subscribe((welcome) => {
      console.log(`Welcome ${welcome.preferences.name}`);
    });
    ```
  */
  getWelcome(): Observable<Welcome> {
    return this.nuclia.rest.get<Welcome>('/user/welcome');
  }

  /**
   * Returns sign up information.
   */
  getSignupInfo(signup_token: string): Observable<SignUpInfo> {
    return this.nuclia.rest.get<SignUpInfo>(`/auth/signup/info?signup_token=${signup_token}`);
  }

  /**
   * Returns the account with the given id or slug, or the one defined in the Nuclia options
   * if no id nor slug is provided.
   */
  getAccount(): Observable<Account>;
  getAccount(accountIdOrSlug?: string): Observable<Account> {
    accountIdOrSlug = accountIdOrSlug || this.nuclia.options.account;
    if (!accountIdOrSlug) {
      throw new Error('Account is not set');
    }
    return this.nuclia.rest.get<Account>(`/account/${accountIdOrSlug}`);
  }

  getStandaloneKbs(): Observable<IStandaloneKb[]> {
    return this.nuclia.rest.get<{ kbs: IStandaloneKb[] }>('/kbs').pipe(map((result) => result.kbs));
  }

  private _getKnowledgeBoxes(
    accountSlug?: string,
    accountId?: string,
    mode: KnowledgeBoxMode = 'kb',
    includeSearchConfigs = true,
  ): Observable<IKnowledgeBoxItem[]> {
    const slug = accountSlug || this.nuclia.options.account;
    const id = accountId || this.nuclia.options.accountId;
    if (!slug || !id) {
      return throwError(
        () =>
          `Account slug and ID must be provided in order to load ${
            mode === 'kb' ? 'KBs' : 'retrieval agents'
          }. You can provide them as parameter or in Nuclia options.`,
      );
    }
    return forkJoin([this.nuclia.rest.getAccountZones(slug), this.getKbIndexes(slug)]).pipe(
      switchMap(([zoneMap, indexes]) => {
        const zones = indexes.reduce((zoneIds, index) => {
          const zoneSlug: string = zoneMap[index.zone_id];
          if (!zoneIds.includes(zoneSlug)) {
            zoneIds.push(zoneSlug);
          }
          return zoneIds;
        }, [] as string[]);
        return zones.length > 0
          ? forkJoin(
              zones.map((zone) =>
                this._getKnowledgeBoxesForZone(id, zone, mode, includeSearchConfigs).pipe(
                  timeout(10000), // When a request is too slow, we assume the zone may be down and skip it
                  catchError(() => {
                    console.error(
                      `Unable to load ${mode === 'kb' ? 'Knowledge Boxes' : 'Retrieval agents'} for zone: ${zone}`,
                    );
                    return of([] as IKnowledgeBoxItem[]);
                  }),
                ),
              ),
            )
          : of([]);
      }),
      map((kbByZone) =>
        kbByZone.reduce((kbList, list) => {
          return kbList.concat(list);
        }, [] as IKnowledgeBoxItem[]),
      ),
    );
  }

  /** Skips the warm-up call if the origin is already known for this zone (e.g. seeded by getAccountZones). */
  private ensureZoneOriginReady(accountId: string, zone: string): Observable<unknown> {
    return this.nuclia.rest.getZoneOrigin(zone) !== undefined
      ? of(undefined)
      : this.nuclia.rest.getAccountZones(accountId);
  }

  private _getKnowledgeBoxesForZone(
    accountId: string,
    zone: string,
    mode: KnowledgeBoxMode = 'kb',
    includeSearchConfigs = true,
  ): Observable<IKnowledgeBoxItem[]> {
    const params = [];
    if (mode !== 'kb') {
      params.push(`mode=${mode}`);
    }
    if (includeSearchConfigs === false) {
      params.push(`include_search_configs=${includeSearchConfigs}`);
    }
    const path = `/account/${accountId}/kbs${params.length > 0 ? `?${params.join('&')}` : ''}`;
    return this.ensureZoneOriginReady(accountId, zone).pipe(
      take(1),
      switchMap(() => this.nuclia.rest.get<IKnowledgeBoxItem[]>(path, undefined, undefined, zone)),
    );
  }

  /**
   * Returns a list of all the Knowledge Boxes for the given account. Account slug and id can be provided in the Nuclia options or as parameters.
   */
  getKnowledgeBoxes(): Observable<IKnowledgeBoxItem[]>;
  getKnowledgeBoxes(
    accountSlug: string,
    accountId: string,
    includeSearchConfigs?: boolean,
  ): Observable<IKnowledgeBoxItem[]>;
  getKnowledgeBoxes(
    accountSlug?: string,
    accountId?: string,
    includeSearchConfigs = true,
  ): Observable<IKnowledgeBoxItem[]> {
    return this._getKnowledgeBoxes(accountSlug, accountId, 'kb', includeSearchConfigs);
  }

  /**
   * Returns the list of Knowledge Boxes for the given account id and zone.
   * @param accountId
   * @param zone
   */
  getKnowledgeBoxesForZone(
    accountId: string,
    zone: string,
    includeSearchConfigs = true,
  ): Observable<IKnowledgeBoxItem[]> {
    return this._getKnowledgeBoxesForZone(accountId, zone, 'kb', includeSearchConfigs);
  }

  /**
   * Returns a list of all the Retrieval Agents for the given account. Account slug and id can be provided in the Nuclia options or as parameters.
   */
  getRetrievalAgents(): Observable<IRetrievalAgentItem[]>;
  getRetrievalAgents(
    accountSlug: string,
    accountId: string,
    mode?: KnowledgeBoxMode,
    includeSearchConfigs?: boolean,
  ): Observable<IRetrievalAgentItem[]>;
  getRetrievalAgents(
    accountSlug?: string,
    accountId?: string,
    mode?: KnowledgeBoxMode,
    includeSearchConfigs = true,
  ): Observable<IRetrievalAgentItem[]> {
    return this._getKnowledgeBoxes(accountSlug, accountId, mode || 'agents', includeSearchConfigs);
  }

  /**
   * Returns the list of Retrieval Agents for the given account id and zone.
   * @param accountId
   * @param zone
   */
  getRetrievalAgentsForZone(
    accountId: string,
    zone: string,
    mode?: KnowledgeBoxMode,
    includeSearchConfigs = true,
  ): Observable<IRetrievalAgentItem[]> {
    return this._getKnowledgeBoxesForZone(accountId, zone, mode || 'agents', includeSearchConfigs);
  }

  /**
   * Returns the Knowledge Box corresponding to the account id, Knowledge Box id and zone provided as parameters or the ones defined in the Nuclia options
   * if no parameters are provided.
   * Zone is mandatory except if the Knowledge Box is from a local NucliaDB instance.
   */
  getKnowledgeBox(): Observable<WritableKnowledgeBox>;
  getKnowledgeBox(accountId: string, knowledgeBoxId: string, zone?: string): Observable<WritableKnowledgeBox>;
  getKnowledgeBox(accountId?: string, knowledgeBoxId?: string, zone?: string): Observable<WritableKnowledgeBox> {
    const accountID = accountId || this.nuclia.options.accountId;
    const kbId = knowledgeBoxId || this.nuclia.options.knowledgeBox;
    const zoneSlug = zone || this.nuclia.options.zone;

    if (accountID) {
      if (!this.nuclia.options.proxy && (!kbId || !zoneSlug)) {
        throw new Error('Knowledge Box id and zone must be provided as parameters or in the Nuclia options');
      }

      const zoneSlugArg = this.nuclia.options.proxy ? undefined : zoneSlug;
      const request: Observable<IKnowledgeBoxBase | IKnowledgeBoxStandalone> = this.nuclia.rest.get<IKnowledgeBoxBase>(
        `/account/${accountID}/kb/${kbId}`,
        undefined,
        undefined,
        zoneSlugArg,
      );

      return request.pipe(map((kb) => new WritableKnowledgeBox(this.nuclia, accountID as string, kb)));
    } else {
      if ((!this.nuclia.options.knowledgeBox && !kbId) || (!this.nuclia.options.zone && !zone)) {
        throw new Error('Knowledge Box id and zone must be provided as parameters or in the Nuclia options');
      }
      return of(
        new WritableKnowledgeBox(this.nuclia, '', {
          id: kbId as string,
          zone: zone || (this.nuclia.options.zone as string),
          slug: '',
          title: '',
        }),
      );
    }
  }

  getRetrievalAgent(): Observable<RetrievalAgent>;
  getRetrievalAgent(accountId: string, retrievalAgentId: string, zone?: string): Observable<RetrievalAgent>;
  getRetrievalAgent(accountId?: string, retrievalAgentId?: string, zone?: string): Observable<RetrievalAgent> {
    const accountID = accountId || this.nuclia.options.accountId;
    const raId = retrievalAgentId || this.nuclia.options.knowledgeBox;
    const zoneSlug = zone || this.nuclia.options.zone;

    if (accountID) {
      if (!this.nuclia.options.proxy && (!raId || !zoneSlug)) {
        throw new Error('Retrieval Agent id and zone must be provided as parameters or in the Nuclia options');
      }
      const request = this.nuclia.rest.get<IKnowledgeBoxBase>(
        `/account/${accountID}/kb/${raId}`,
        undefined,
        undefined,
        this.nuclia.options.proxy ? undefined : zoneSlug,
      );

      return request.pipe(map((kb) => new RetrievalAgent(this.nuclia, accountID as string, kb)));
    } else {
      if ((!this.nuclia.options.knowledgeBox && !raId) || (!this.nuclia.options.zone && !zone)) {
        throw new Error('Retrieval Agent id and zone must be provided as parameters or in the Nuclia options');
      }
      return of(
        new RetrievalAgent(this.nuclia, '', {
          id: raId as string,
          zone: zone || (this.nuclia.options.zone as string),
          slug: '',
          title: '',
        }),
      );
    }
  }

  /**
   * Creates a new Knowledge Box.
   * Zone parameter is mandatory.
   * Example:
    ```ts
    const knowledgeBox = {
      slug: 'my-kb',
      title: 'My knowledge box',
    };
    nuclia.db.createKnowledgeBox('my-account-id', 'europe-1', knowledgeBox).subscribe((knowledgeBox) => {
      console.log('knowledge box', knowledgeBox);
    });
    ```
  */
  createKnowledgeBox(
    accountId: string,
    knowledgeBox: KnowledgeBoxCreation,
    zone: string,
  ): Observable<WritableKnowledgeBox> {
    return this.nuclia.rest
      .post<IKnowledgeBoxBase>(`/account/${accountId}/kbs`, knowledgeBox, undefined, undefined, undefined, zone)
      .pipe(map((res) => res.id))
      .pipe(
        switchMap((id) => {
          if (!id) {
            throw new Error('Knowledge Box creation failed');
          }
          return this.getKnowledgeBox(accountId, id, zone);
        }),
      );
  }

  /**
   * Creates a new Retrieval Agent.
    ```ts
    const retrievalAgent = {
      slug: 'my-arag',
      title: 'My retrieval agent',
      mode: 'agent'
    };
    nuclia.db.createRetrievalAgent('my-account-id', 'europe-1', retrievalAgent).subscribe((retrievalAgent) => {
      console.log('retrieval agent', retrievalAgent);
    });
   */
  createRetrievalAgent(
    accountId: string,
    retrievalAgent: RetrievalAgentCreation,
    zone: string,
  ): Observable<RetrievalAgent> {
    return this.nuclia.rest
      .post<IRetrievalAgentBase>(`/account/${accountId}/kbs`, retrievalAgent, undefined, undefined, undefined, zone)
      .pipe(
        map((res) => res.id),
        switchMap((id) => {
          if (!id) {
            throw new Error('Retrieval Agent creation failed');
          }
          return this.getRetrievalAgent(accountId, id, zone);
        }),
      );
  }

  /**
   * Get usage metric for the account.
   * @param accountId Account identifier
   * @param from Timestamp of the moment from which we want the metrics.
   * @param to Timestamp of the moment until which we want the metrics. When not provided, the metrics are returned "until now".
   * @param knowledgeBoxId Knowledge Box identifier to get the metrics for a specific Knowledge Box (returns the metrics aggregated for all the Knowledge Boxes of the account by default)
   * @param aggregation Define how the metrics are aggregated. By default, the endpoint returns only one point aggregating all the data for the specified date range. But you can have one point by:
   * - "hour"
   * - "day"
   * - "week"
   * - "month"
   * - "quarter"
   * - "year"
   * - "millennium" (used by default)
   * @param nuaKeyId NUA key identifier to get the metrics for a specific NUA key.
   */
  getUsage(
    accountId: string,
    from: string,
    to?: string,
    knowledgeBoxId?: string,
    aggregation?: UsageAggregation,
    nuaKeyId?: string,
    projectId?: string,
  ): Observable<UsagePoint[]> {
    const params = [`from=${from}`];
    if (to) {
      params.push(`to=${to}`);
    }
    if (knowledgeBoxId) {
      params.push(`knowledgebox=${knowledgeBoxId}`);
    } else if (nuaKeyId) {
      params.push(`nua_key_id=${nuaKeyId}`);
    }
    if (projectId) {
      params.push(`dataproject=${projectId}`);
    }
    if (aggregation) {
      params.push(`aggregation=${aggregation}`);
    }
    return this.nuclia.rest.get<UsagePoint[]>(`/account/${accountId}/usage?${params.join('&')}`);
  }

  /**
   * Uploads and pushes a file to Nuclia Understanding API.
   *
   * _Requires a NUA token._
   *
   * Example:

    ```ts
    const file = input.files[0];
    nuclia.db.upload(file).subscribe({
    next: (response) => {
      console.log('file uploaded', response);
    },
    error: (error) => {
      console.error(error);
    },
    });
    ```
   */
  upload(file: FileWithMetadata): Observable<ProcessingPushResponse> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /process');
    }
    return uploadToProcess(this.nuclia, this.getNUAKey(), file, { md5: file.md5 }).pipe(
      switchMap((token) =>
        this.nuclia.rest.post<ProcessingPushResponse>(
          '/processing/push',
          {
            filefield: { file: token },
          },
          this.getNUAHeader(),
        ),
      ),
    );
  }

  /**
   * Pulls the latest data from Nuclia Understanding API.
   *
   * _Requires a NUA token._
   */
  pull(): Observable<ProcessingPullResponse> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /processing');
    }
    return this.nuclia.rest.get<ProcessingPullResponse>('/processing/pull', this.getNUAHeader());
  }

  getNUAActivity(accountId: string, client_id: string, zoneSlug: string, pageIndex = 0): Observable<EventList> {
    return this.nuclia.rest.get<EventList>(
      `/account/${accountId}/nua_client/${client_id}/activity?page=${pageIndex}`,
      undefined,
      undefined,
      zoneSlug,
    );
  }

  /** Returns the list of NUA clients for the given account and zone. */
  getNUAClientsForZone(accountId: string, zoneSlug: string): Observable<NUAClient[]> {
    return this.ensureZoneOriginReady(accountId, zoneSlug).pipe(
      take(1),
      switchMap(() =>
        this.nuclia.rest.get<{ clients: NUAClient[] }>(
          `/account/${accountId}/nua_clients`,
          undefined,
          undefined,
          zoneSlug,
        ),
      ),
      timeout(10000), // When a request is too slow, we assume the zone may be down and skip it
      map(({ clients }) => clients.map((client) => ({ ...client, zone: zoneSlug }) as NUAClient)),
      catchError(() => of([] as NUAClient[])),
    );
  }

  getNUAClients(accountId: string): Observable<NUAClient[]> {
    return this.nuclia.rest.getAccountZones(accountId).pipe(
      switchMap((zones) =>
        forkJoin(Object.values(zones).map((zoneSlug) => this.getNUAClientsForZone(accountId, zoneSlug))),
      ),
      map((response) =>
        response.reduce((allClients, clients) => {
          return allClients.concat(clients);
        }, [] as NUAClient[]),
      ),
    );
  }

  getNUAClient(accountId: string, internalId: string, zone: string): Observable<NUAClient> {
    return this.nuclia.rest.get<NUAClient>(
      `/account/${accountId}/nua_client/${internalId}`,
      undefined,
      undefined,
      zone,
    );
  }

  hasNUAClient(): boolean {
    return !!this.getNUAKey();
  }

  getNUAKey(): string {
    return this.nuclia.options.nuaKey || '';
  }

  getNUAHeader(): { 'x-nuclia-nuakey': string } {
    return {
      'x-nuclia-nuakey': `Bearer ${this.getNUAKey()}`,
    };
  }

  /**
   * Creates a NUA client and a NUA token.
   * Zone parameter must be provided except when working with a local NucliaDB instance.
   * @param accountId Account identifier
   * @param data NUA client data
   */
  createNUAClient(accountId: string, data: NUAClientPayload): Observable<NUAClientResponse>;
  createNUAClient(accountId: string, data: NUAClientPayload, zone: string): Observable<NUAClientResponse>;
  createNUAClient(accountId?: string, data?: NUAClientPayload, zone?: string): Observable<NUAClientResponse> {
    if (!accountId || !data) {
      const error = 'Account and data are required to create a NUA client';
      console.error(error);
      return throwError(() => error);
    }

    const payload: NUAClientPayload = { ...data };
    if (payload.webhook) {
      payload.processing_webhook = { uri: payload.webhook };
      delete payload.webhook;
    }

    return this.nuclia.rest
      .post<NUAClientResponse>(`/account/${accountId}/nua_clients`, payload, undefined, undefined, undefined, zone)
      .pipe(
        catchError((err) => {
          if (err.status === 409 && data.client_id) {
            return this.renewNUAClient(accountId, data.client_id);
          } else {
            throw err;
          }
        }),
      );
  }

  /**
   * Edit a NUA key
   * @param accountId Account identifier
   * @param internalId NUA client internal identifier
   * @param data
   */
  editNUAClient(
    accountId: string,
    internalId: string,
    data: NUAClientEditPayload,
    zone: string,
  ): Observable<NUAClient> {
    return this.nuclia.rest.patch<NUAClient>(
      `/account/${accountId}/nua_client/${internalId}`,
      data,
      undefined,
      undefined,
      undefined,
      zone,
    );
  }

  /**
   *  Renews a NUA token.
   *  Zone parameter must be provided except when working with a local NucliaDB instance.
   */
  renewNUAClient(accountId: string, internalId: string): Observable<NUAClientResponse>;
  renewNUAClient(accountId: string, internalId: string, zone: string): Observable<NUAClientResponse>;
  renewNUAClient(accountId?: string, internalId?: string, zone?: string): Observable<NUAClientResponse> {
    return this.nuclia.rest.put<NUAClientResponse>(
      `/account/${accountId}/nua_client/${internalId}/key`,
      {},
      undefined,
      undefined,
      undefined,
      zone,
    );
  }

  /**
   * Deletes a NUA client.
   * Zone parameter must be provided except when working with a local NucliaDB instance.
   */
  deleteNUAClient(accountId: string, internalId: string): Observable<void>;
  deleteNUAClient(accountId: string, internalId: string, zone: string): Observable<void>;
  deleteNUAClient(accountId?: string, internalId?: string, zone?: string): Observable<void> {
    return this.nuclia.rest.delete(`/account/${accountId}/nua_client/${internalId}`, undefined, undefined, zone);
  }

  /**
   * Get NUA guardrail policies for the given account.
   * @param accountId
   * @returns
   */
  getNuaGuardPolicies(accountId: string): Observable<NuaGuardPolicy[]> {
    return this.nuclia.rest.getAccountZones(accountId).pipe(
      switchMap((zones) =>
        forkJoin(Object.values(zones).map((zoneSlug) => this.getNuaGuardPoliciesForZone(accountId, zoneSlug))),
      ),
      map((response) =>
        response.reduce((allGuards, guards) => {
          return allGuards.concat(guards);
        }, [] as NuaGuardPolicy[]),
      ),
    );
  }

  /**
   * Get NUA guardrail policies for the given account and zone.
   * @param accountId
   * @param zone
   * @returns
   */
  getNuaGuardPoliciesForZone(accountId: string, zone: string): Observable<NuaGuardPolicy[]> {
    return this.ensureZoneOriginReady(accountId, zone).pipe(
      take(1),
      switchMap(() =>
        this.nuclia.rest.get<NuaGuardPolicy[]>(`/account/${accountId}/guardrail_policies`, undefined, undefined, zone),
      ),
      timeout(10000), // When a request is too slow, we assume the zone may be down and skip it
      map((policies) => policies.map((policy) => ({ ...policy, zone }))),
      catchError(() => of([] as NuaGuardPolicy[])),
    );
  }

  /**
   * Get the NUA guardrail policy matching the given guardrail ID on the given account and zone.
   * @param guardId
   * @param accountId
   * @param zone
   * @returns
   */
  getNuaGuardPolicy(guardId: string, accountId: string, zone: string): Observable<NuaGuardPolicy | undefined> {
    return this.ensureZoneOriginReady(accountId, zone).pipe(
      take(1),
      switchMap(() =>
        this.nuclia.rest.get<NuaGuardPolicy>(
          `/account/${accountId}/guardrail_policies/${guardId}`,
          undefined,
          undefined,
          zone,
        ),
      ),
      timeout(10000), // When a request is too slow, we assume the zone may be down and skip it
      catchError(() => of(undefined)),
    );
  }

  /**
   * Create a NUA guardrail policy on the given account and zone.
   * @param accountId
   * @param zone
   * @param data
   * @returns
   */
  createNuaGuardPolicy(accountId: string, zone: string, data: NuaGuardPolicyPayload): Observable<NuaGuardPolicy> {
    if (!accountId || !data) {
      const error = 'Account and data are required to create a NUA guardrail policy';
      console.error(error);
      return throwError(() => error);
    }

    return this.nuclia.rest
      .post<NuaGuardPolicyResponse>(
        `/account/${accountId}/guardrail_policies`,
        data,
        undefined,
        undefined,
        undefined,
        zone,
      )
      .pipe(map((policy) => ({ ...policy, zone })));
  }

  /**
   * Edit the NUA guardrail matching the given identifier and the given account and zone.
   * @param guardId
   * @param accountId
   * @param zone
   * @param data
   * @returns
   */
  editNuaGuardPolicy(
    guardId: string,
    accountId: string,
    zone: string,
    data: Partial<NuaGuardPolicyPayload>,
  ): Observable<NuaGuardPolicy> {
    if (!guardId || !accountId || !data) {
      const error = 'Account, guardrail identifier and data are required to edit a NUA guardrail policy';
      console.error(error);
      return throwError(() => error);
    }

    return this.nuclia.rest
      .patch<NuaGuardPolicyResponse>(
        `/account/${accountId}/guardrail_policies/${guardId}`,
        data,
        undefined,
        undefined,
        undefined,
        zone,
      )
      .pipe(map((policy) => ({ ...policy, zone })));
  }

  /**
   * Delete a NUA guardrail policy from the given account and zone.
   * @param guardId
   * @param accountId
   * @param zone
   * @returns
   */
  deleteNuaGuardPolicy(guardId: string, accountId: string, zone: string): Observable<void> {
    return this.nuclia.rest.delete(`/account/${accountId}/guardrail_policies/${guardId}`, undefined, undefined, zone);
  }

  /**
   * Get learning configuration schema.
   * This method is requiring account id and zone parameters.
   */
  getLearningSchema(accountId: string, zone: string): Observable<LearningConfigurations> {
    const request = this.nuclia.rest.get<LearningConfigurations>(
      `/account/${accountId}/schema`,
      undefined,
      undefined,
      zone,
    );
    return request.pipe(map((config) => improveSchemaNames(normalizeSchemaProperty(config))));
  }

  /**
   * Extract NER tokens from a text.
   */
  predictTokens(text: string): Observable<PredictedToken[]> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /predict');
    }
    return this.nuclia.rest
      .get<{
        tokens: PredictedToken[];
        time: number;
      }>(`/predict/tokens?text=${encodeURIComponent(text)}`, this.getNUAHeader())
      .pipe(map((response) => response.tokens));
  }

  /**
   * Generate an answer from a question and a context.
   */
  predictAnswer(question: string, context: string[], model?: string): Observable<string> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /predict');
    }
    const modelParam = model ? `?model=${encodeURIComponent(model)}` : '';
    return this.nuclia.rest
      .post<Response>(
        `/predict/chat${modelParam}`,
        {
          question,
          user_id: 'Anonymous',
          query_context: context,
        },
        this.getNUAHeader(),
        true,
      )
      .pipe(
        concatMap((res) => from(res.text())),
        map((answer) => answer.slice(0, -1)),
      );
  }

  /**
   * Analyse a sentence, returning the language, the entities intent and the embeddings.
   */
  predictQuery(text: string, rephrase?: boolean, model?: string, rephrase_prompt?: string): Observable<QueryInfo> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /predict');
    }
    let queryParams = `?text=${encodeURIComponent(text)}`;
    if (rephrase) {
      queryParams += `&rephrase=true`;
      if (rephrase_prompt) {
        queryParams += `&rephrase_prompt=${encodeURIComponent(rephrase_prompt)}`;
      }
    }
    if (model) {
      queryParams += `&generative_model=${encodeURIComponent(model)}`;
    }
    return this.nuclia.rest.get<QueryInfo>(`/predict/query${queryParams}`, this.getNUAHeader());
  }

  /**
   * Generate a summary from a text.
   *
   * The optional `user_prompt` parameter allows you to provide a custom prompt to the model,
   * it must use the `{text}` placeholder to indicate where the resource text should be inserted
   * (example: 'Make a one-line summary of the following text: {text}').
   */
  predictSummarize(
    text: string,
    user_prompt?: string,
    model = 'chatgpt-azure-4o',
    summary_kind: 'simple' | 'extended' = 'simple',
  ): Observable<string> {
    if (!this.hasNUAClient()) {
      throw new Error('NUA key is needed to be able to call /predict');
    }
    const modelParam = model ? `?model=${encodeURIComponent(model)}` : '';
    const retryDelays = [0, 1000, 2000, 5000, 10000];
    const retryConfig: RetryConfig = {
      count: retryDelays.length,
      delay: (error, retryCount) => timer(retryDelays[retryCount - 1]),
    };
    return defer(() =>
      this.nuclia.rest.post<{ summary: string }>(
        `/predict/summarize${modelParam}`,
        {
          resources: {
            text: {
              fields: {
                text,
              },
            },
          },
          summary_kind,
          user_prompt,
        },
        this.getNUAHeader(),
      ),
    ).pipe(
      retry(retryConfig),
      map((answer) => answer.summary),
    );
  }

  /**
   * Get an account user by their id
   * @param accountSlug
   * @param userId
   */
  getAccountUser(accountSlug: string, userId: string): Observable<Partial<FullAccountUser>> {
    return this.nuclia.rest.get(`/account/${accountSlug}/user/${userId}`);
  }

  /**
   * Get the list of all users of an account
   * @param accountSlug
   */
  getAccountUsers(accountSlug: string): Observable<FullAccountUser[]> {
    return this.nuclia.rest.get(`/account/${accountSlug}/users`);
  }

  /**
   * Add and/or delete users from an account
   * @param accountSlug
   * @param users
   */
  setAccountUsers(accountSlug: string, users: AccountUsersPayload): Observable<void> {
    const url = `/account/${accountSlug}/users`;
    return this.nuclia.rest.patch(url, users);
  }

  /**
   * Invite a user to an account
   * @param accountSlug
   * @param data
   */
  inviteToAccount(accountSlug: string, data: InviteAccountUserPayload): Observable<void> {
    const url = `/account/${accountSlug}/invite`;
    if (!data.came_from) {
      data.came_from = location.origin;
    }
    return this.nuclia.rest.post(url, data);
  }

  /**
   * List pending account invitations
   * @param accountId
   */
  getAccountInvitations(accountId: string): Observable<PendingInvitation[]> {
    return this.nuclia.rest.get(`/account/${accountId}/invites`);
  }

  /**
   * Delete account invitation
   * @param accountId
   * @param email
   */
  deleteAccountInvitation(accountId: string, email: string): Observable<void> {
    return this.nuclia.rest.delete(`/account/${accountId}/invite/${email}`);
  }

  /**
   * Get the list of custom models of an account
   */
  getModels(accountId: string, zone: string) {
    return this.nuclia.rest.get<CustomModelItem[]>(`/account/${accountId}/models`, undefined, undefined, zone);
  }

  /**
   * Get a custom models
   */
  getModel(modelId: string, accountId: string, zone: string) {
    return this.nuclia.rest.get<CustomModel>(`/account/${accountId}/model/${modelId}`, undefined, undefined, zone);
  }

  /**
   * Add a custom model to a Knowledge Box
   */
  addModelToKb(modelId: string, accountId: string, kbId: string, zone: string) {
    return this.nuclia.rest.post<void>(
      `/account/${accountId}/models/${kbId}`,
      { id: modelId },
      undefined,
      undefined,
      true,
      zone,
    );
  }

  /**
   * Add a custom model to a Knowledge Box
   */
  deleteModelFromKb(modelId: string, accountId: string, kbId: string, zone: string) {
    return this.nuclia.rest.delete(`/account/${accountId}/models/${kbId}/${modelId}`, undefined, true, zone);
  }

  /**
   * Get the list of model configurations of an account
   */
  getModelConfigurations(accountId: string, zone: string) {
    return this.nuclia.rest.get<ModelConfigurationItem[]>(
      `/account/${accountId}/default_models`,
      undefined,
      undefined,
      zone,
    );
  }

  /**
   * Get a model configuration
   */
  getModelConfiguration(modelId: string, accountId: string, zone: string) {
    return this.nuclia.rest.get<ModelConfiguration>(
      `/account/${accountId}/default_model/${modelId}`,
      undefined,
      undefined,
      zone,
    );
  }

  /**
   * Creates a new model configuration
   */
  createModelConfiguration(model: ModelConfigurationCreation, accountId: string, zone: string) {
    return this.nuclia.rest.post<{ id: string }>(
      `/account/${accountId}/default_models`,
      model,
      undefined,
      undefined,
      true,
      zone,
    );
  }

  /**
   * Updates a model configuration
   */
  updateModelConfiguration(
    model: ModelConfigurationCreation,
    modelId: string,
    accountId: string,
    zone: string,
  ): Observable<void> {
    return this.nuclia.rest.patch(
      `/account/${accountId}/default_model/${modelId}`,
      model,
      undefined,
      undefined,
      true,
      zone,
    );
  }

  /**
   * Deletes a model configuration
   */
  deleteModelConfiguration(modelId: string, accountId: string, zone: string): Observable<void> {
    return this.nuclia.rest.delete(`/account/${accountId}/default_model/${modelId}`, undefined, true, zone);
  }

  /**
   * Get the list of projects of an account for the given zone
   */
  getProjectsForZone(accountId: string, zoneSlug: string): Observable<Project[]> {
    return this.nuclia.rest.get<Projects>(`/dataplatform/${accountId}/projects`, undefined, undefined, zoneSlug).pipe(
      map((projects) => projects.data.map((project) => ({ ...project, zone: zoneSlug }))),
      catchError(() => of([])),
    );
  }

  /**
   * Get the list of projects of an account
   */
  getProjects(accountId: string): Observable<Project[]> {
    return this.nuclia.rest.getAccountZones(accountId).pipe(
      switchMap((zones) =>
        forkJoin(Object.values(zones).map((zoneSlug) => this.getProjectsForZone(accountId, zoneSlug))),
      ),
      map((response) => response.flat()),
    );
  }

  /**
   * Creates a new project
   */
  createProject(accountId: string, project: ProjectCreation, zoneSlug: string): Observable<Project> {
    return this.nuclia.rest
      .post<
        Omit<Project, 'zone'>
      >(`/dataplatform/${accountId}/projects`, project, undefined, undefined, undefined, zoneSlug)
      .pipe(map((created) => ({ ...created, zone: zoneSlug })));
  }

  /**
   * Deletes a project
   */
  deleteProject(accountId: string, projectId: string, zoneSlug: string): Observable<void> {
    return this.nuclia.rest.delete(`/dataplatform/${accountId}/projects/${projectId}`, undefined, undefined, zoneSlug);
  }
}
