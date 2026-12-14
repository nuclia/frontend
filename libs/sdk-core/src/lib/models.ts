import type { Observable } from 'rxjs';
import type { AuthInfo, AuthTokens, JwtUser, MagicAction, NucliaDBRole } from './auth';
import {
  Account,
  AccountCreation,
  AccountModification,
  AccountStatus,
  AccountTypes,
  CustomModel,
  CustomModelItem,
  EventList,
  IKnowledgeBoxItem,
  IRetrievalAgentItem,
  IStandaloneKb,
  KbIndex,
  KBRoles,
  KnowledgeBox,
  KnowledgeBoxCreation,
  KnowledgeBoxMode,
  LearningConfigurations,
  ModelConfiguration,
  ModelConfigurationCreation,
  ModelConfigurationItem,
  NUAClient,
  NUAClientEditPayload,
  NUAClientPayload,
  NUAClientResponse,
  NuaGuardPolicy,
  NuaGuardPolicyPayload,
  PredictedToken,
  ProcessingPullResponse,
  ProcessingPushResponse,
  Project,
  ProjectCreation,
  QueryInfo,
  RetrievalAgent,
  RetrievalAgentCreation,
  SignUpInfo,
  UsageAggregation,
  UsagePoint,
  Welcome,
  WritableKnowledgeBox,
} from './db';

export interface INuclia {
  options: NucliaOptions;
  auth: IAuthentication;
  rest: IRest;
  db: IDb;
  events?: IEvents;
  get backend(): string;
  get regionalBackend(): string;
  get knowledgeBox(): KnowledgeBox;
}

export interface IEvents {
  emit<T = any>(eventName: string, data: T): void;
  on<T = any>(eventName: string): Observable<T>;
  log(eventName: string, data: any): void;
  dump(): Observable<{ [name: string]: any }>;
}

export interface IAuthentication {
  isAuthenticated(): Observable<boolean>;
  hasLoggedOut(): Observable<boolean>;
  logout(): void;
  getAuthHeaders(): { [key: string]: string };
  getAuthHeaders(method: string, path: string): { [key: string]: string };
  getToken(force?: boolean): string;
  getRefreshToken(): string;
  authenticate(tokens: AuthTokens): boolean;
  setPassword(password: string): Observable<boolean>;
  deleteAuthenticatedUser(): Observable<void>;
  requestEmailOtp(): Observable<void>;
  getJWTUser(): JwtUser | null;
  getAuthInfo(includeIP?: boolean): Observable<AuthInfo>;
  redirectToOAuth(queryParams?: { [key: string]: string | boolean }, oauthUrlParams?: { [key: string]: string }): void;
  processAuthorizationResponse(authCode: string, returnedState: string): Observable<{ success: boolean; state: any }>;
  getAuthUrl(): string;
  validateMagicToken(token: string, zone?: string): Observable<MagicAction>;
}

export interface IRest {
  get<T>(
    path: string,
    extraHeaders?: { [key: string]: string },
    doNotParse?: boolean,
    zoneSlug?: string,
  ): Observable<T>;
  post<T>(
    path: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any,
    extraHeaders?: { [key: string]: string },
    doNotParse?: boolean,
    synchronous?: boolean,
    zoneSlug?: string,
  ): Observable<T>;
  put<T>(
    path: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any,
    extraHeaders?: { [key: string]: string },
    doNotParse?: boolean,
    synchronous?: boolean,
    zoneSlug?: string,
  ): Observable<T>;
  patch<T>(
    path: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any,
    extraHeaders?: { [key: string]: string },
    doNotParse?: boolean,
    synchronous?: boolean,
    zoneSlug?: string,
  ): Observable<T>;
  delete<T = void>(
    path: string,
    extraHeaders?: { [key: string]: string },
    synchronous?: boolean,
    zoneSlug?: string,
    body?: any,
    doNotParse?: boolean,
  ): Observable<T>;
  head(path: string, extraHeaders?: { [key: string]: string }): Observable<Response>;
  getZones(): Observable<{ [key: string]: string }>;
  getZoneSlug(zoneId: string): Observable<string>;
  getAccountZones(accountIdOrSlug: string): Observable<{ [key: string]: string }>;
  getZoneOrigin(slug: string): string | null | undefined;
  setZoneOrigins(origins: { [slug: string]: string | null }): void;
  getFullUrl(path: string): string;
  getObjectURL(path: string): Observable<string>;
  getStreamedResponse(
    path: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any,
    extraHeaders?: { [key: string]: string },
  ): Observable<{ data: Uint8Array; incomplete: boolean; headers: Headers }>;

  getStreamMessages(path: string, controller: AbortController): Observable<{ data: Uint8Array; headers: Headers }>;
  checkAuthorization(path: string): Observable<{ allowed: boolean; roles: (KBRoles | NucliaDBRole)[] }>;

  getHeaders(
    method: string,
    path: string,
    extraHeaders?: { [key: string]: string },
    synchronous?: boolean,
    formData?: boolean,
  ): {
    [key: string]: string;
  };

  getWsUrl(path: string, ephemeralToken: string): string;
}
export interface IDb {
  getAccounts(): Observable<Account[]>;
  getKbIndexes(accountSlug: string): Observable<KbIndex[]>;
  createAccount(account: AccountCreation): Observable<Account>;
  getAccountStatus(accountSlug: string): Observable<AccountStatus>;
  modifyAccount(accountSlug: string, data: AccountModification): Observable<void>;
  deleteAccount(accountSlug: string, otpCode?: string): Observable<void>;
  getWelcome(): Observable<Welcome>;
  getSignupInfo(signup_token: string): Observable<SignUpInfo>;
  getAccount(): Observable<Account>;
  getAccount(accountIdOrSlug?: string): Observable<Account>;
  getStandaloneKbs(): Observable<IStandaloneKb[]>;
  getKnowledgeBoxes(): Observable<IKnowledgeBoxItem[]>;
  getKnowledgeBoxes(
    accountSlug: string,
    accountId: string,
    includeSearchConfigs?: boolean,
  ): Observable<IKnowledgeBoxItem[]>;
  getKnowledgeBoxesForZone(
    accountId: string,
    zone: string,
    includeSearchConfigs?: boolean,
  ): Observable<IKnowledgeBoxItem[]>;
  getKnowledgeBox(): Observable<WritableKnowledgeBox>;
  getKnowledgeBox(accountId: string, knowledgeBoxId: string, zone?: string): Observable<WritableKnowledgeBox>;
  createKnowledgeBox(
    accountId: string,
    knowledgeBox: KnowledgeBoxCreation,
    zone?: string,
  ): Observable<WritableKnowledgeBox>;

  getRetrievalAgents(): Observable<IRetrievalAgentItem[]>;
  getRetrievalAgents(
    accountSlug: string,
    accountId: string,
    mode?: KnowledgeBoxMode,
    includeSearchConfigs?: boolean,
  ): Observable<IRetrievalAgentItem[]>;
  getRetrievalAgentsForZone(
    accountId: string,
    zone: string,
    mode?: KnowledgeBoxMode,
    includeSearchConfigs?: boolean,
  ): Observable<IRetrievalAgentItem[]>;
  getRetrievalAgent(): Observable<RetrievalAgent>;
  getRetrievalAgent(accountId: string, retrievalAgentId: string, zone?: string): Observable<RetrievalAgent>;
  createRetrievalAgent(
    accountId: string,
    retrievalAgent: RetrievalAgentCreation,
    zone: string,
  ): Observable<RetrievalAgent>;

  getUsage(
    accountId: string,
    from: string,
    to?: string,
    knowledgeBox?: string,
    aggregation?: UsageAggregation,
    nuaKeyId?: string,
    projectId?: string,
  ): Observable<UsagePoint[]>;
  upload(file: File): Observable<ProcessingPushResponse>;
  pull(): Observable<ProcessingPullResponse>;
  getNUAClients(accountId: string): Observable<NUAClient[]>;
  getNUAClientsForZone(accountId: string, zoneSlug: string): Observable<NUAClient[]>;
  getNUAClient(accountId: string, client_id: string, zone: string): Observable<NUAClient>;
  createNUAClient(accountId: string, data: NUAClientPayload): Observable<NUAClientResponse>;
  createNUAClient(accountId: string, data: NUAClientPayload, zone: string): Observable<NUAClientResponse>;
  editNUAClient(accountId: string, internalId: string, data: NUAClientEditPayload, zone: string): Observable<NUAClient>;
  renewNUAClient(accountId: string, internalId: string): Observable<NUAClientResponse>;
  renewNUAClient(accountId: string, internalId: string, zone: string): Observable<NUAClientResponse>;
  deleteNUAClient(accountId: string, internalId: string): Observable<void>;
  deleteNUAClient(accountId: string, internalId: string, zone: string): Observable<void>;
  hasNUAClient(): boolean;
  getNUAActivity(accountId: string, client_id: string, zoneSlug: string, pageIndex?: number): Observable<EventList>;
  getLearningSchema(accountId: string, zone: string): Observable<LearningConfigurations>;
  predictTokens(text: string): Observable<PredictedToken[]>;
  predictAnswer(question: string, context: string[], model?: string): Observable<string>;
  predictQuery(text: string, rephrase?: boolean, model?: string, rephrase_prompt?: string): Observable<QueryInfo>;
  predictSummarize(
    text: string,
    user_prompt?: string,
    model?: string,
    summary_kind?: 'simple' | 'extended',
  ): Observable<string>;
  getAccountUser(accountSlug: string, userId: string): Observable<Partial<FullAccountUser>>;
  getAccountUsers(accountSlug: string): Observable<FullAccountUser[]>;
  setAccountUsers(accountSlug: string, users: AccountUsersPayload): Observable<void>;
  inviteToAccount(accountSlug: string, data: InviteAccountUserPayload): Observable<void>;
  getAccountInvitations(accountId: string): Observable<PendingInvitation[]>;
  deleteAccountInvitation(accountId: string, email: string): Observable<void>;
  getModels(accountId: string, zone: string): Observable<CustomModelItem[]>;
  getModel(modelId: string, accountId: string, zone: string): Observable<CustomModel>;
  addModelToKb(modelId: string, accountId: string, kbId: string, zone: string): Observable<void>;
  deleteModelFromKb(modelId: string, accountId: string, kbId: string, zone: string): Observable<void>;
  getModelConfigurations(accountId: string, zone: string): Observable<ModelConfigurationItem[]>;
  getModelConfiguration(modelId: string, accountId: string, zone: string): Observable<ModelConfiguration>;
  createModelConfiguration(
    model: ModelConfigurationCreation,
    accountId: string,
    zone: string,
  ): Observable<{ id: string }>;
  updateModelConfiguration(
    model: ModelConfigurationCreation,
    modelId: string,
    accountId: string,
    zone: string,
  ): Observable<void>;
  deleteModelConfiguration(modelId: string, accountId: string, zone: string): Observable<void>;

  getNuaGuardPolicies(accountId: string): Observable<NuaGuardPolicy[]>;
  getNuaGuardPoliciesForZone(accountId: string, zone: string): Observable<NuaGuardPolicy[]>;
  getNuaGuardPolicy(guardId: string, accountId: string, zone: string): Observable<NuaGuardPolicy | undefined>;
  createNuaGuardPolicy(accountId: string, zone: string, data: NuaGuardPolicyPayload): Observable<NuaGuardPolicy>;
  editNuaGuardPolicy(
    guardId: string,
    accountId: string,
    zone: string,
    data: Partial<NuaGuardPolicyPayload>,
  ): Observable<NuaGuardPolicy>;
  deleteNuaGuardPolicy(guardId: string, accountId: string, zone: string): Observable<void>;
  getProjectsForZone(accountId: string, zoneSlug: string): Observable<Project[]>;
  getProjects(accountId: string): Observable<Project[]>;
  createProject(accountId: string, project: ProjectCreation, zone: string): Observable<Project>;
  deleteProject(accountId: string, projectId: string, zone: string): Observable<void>;
}

export interface NucliaOptions {
  /**
   * The Nuclia backend to use.
   *
   * Example: `https://accounts.progress.cloud/api` */
  backend: string;
  /**
   * The geographical zone for the regional API calls.
   *
   * Example: `europe-1` */
  zone?: string;
  /**
   * The regional base doamin prefix.
   *
   * Example: `europe-1` */
  regionalPrefix?: string;
  /**
   * Allows you to make calls to a private Knowledge Box.
   *
   * It can be used in a server-side app, but never in a web app.
   */
  apiKey?: string;
  /**
   * Allows you to make calls the NUA processing.
   */
  nuaKey?: string;
  /**
   * The Nuclia account slug.
   *
   * Example: `my-account`
   */
  account?: string;
  accountType?: AccountTypes;
  /**
   * The Nuclia account id.
   */
  accountId?: string;
  /**
   * The Nuclia Knowledge Box unique id.
   *
   * Example: `17815eb2-06a5-40ee-a5aa-b2f9dbc5da70` */
  knowledgeBox?: string;
  /**
   * The Knowledge Box slug.
   *
   * Example: `my-kb` */
  kbSlug?: string;
  client?: string;
  /** Indicates if you are using a proxy. */
  proxy?: boolean;
  /**
   * Indicates if the Knowledge Box is public or not.
   *
   * Set it to `false` when using a private Knowledge Box.
   */
  public?: boolean;
  /**
   * OAuth parameters.
   */
  oauth?: {
    client_id: string;
  };
  /**
   * Allow to modify the headers for the REST calls.
   */
  modifyHeaders?: (headers: { [key: string]: string }) => { [key: string]: string };
  /**
   * Called synchronously by `auth.logout()` after the SDK has removed its own tokens and before it redirects.
   * Use it to remove application data stored in the browser (e.g. other `localStorage` keys).
   */
  onLogout?: () => void;
}

export type PromiseMapper<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => Observable<infer V> ? (...args: A) => Promise<V> : T[K];
};

export interface IErrorResponse {
  status: number;
  detail: string;
  type: 'error';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body?: any;
}
export type AccountRoles = 'AOWNER' | 'AMEMBER';
export interface FullAccountUser {
  id: string;
  name: string;
  email: string;
  role: AccountRoles;
}

export interface AccountUser {
  id: string;
  role: AccountRoles;
}

export interface AccountUsersPayload {
  add?: AccountUser[];
  delete?: string[];
}

export interface InviteAccountUserPayload {
  email: string;
  role?: AccountRoles;
  came_from?: string;
}

export interface PendingInvitation {
  email: string;
  role: AccountRoles;
  expires: string;
}
