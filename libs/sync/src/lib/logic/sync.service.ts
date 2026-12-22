import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  BackendConfigurationService,
  ColoredLabel,
  FeaturesService,
  NotificationService,
} from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  BrowseOptions,
  ExternalConnection,
  ExternalConnectionCredentials,
  Job,
  JobsPage,
  NucliaOptions,
  StorageSite,
  StorageStructure,
  SyncConfiguration,
  SyncConfigurationCreate,
  SyncConfigurationUpdate,
  WritableKnowledgeBox,
} from '@nuclia/core';
import { compareDesc } from 'date-fns';
import { BehaviorSubject, catchError, filter, forkJoin, map, Observable, of, switchMap, take, tap } from 'rxjs';
import { ConfluenceConnector } from './connectors/confluence';
import { FolderConnector } from './connectors/folder';
import { OAuthConnector } from './connectors/oauth';
import { ONEDRIVE_CONNECTOR_ID, OneDriveImpl } from './connectors/onedrive';
import { RSSConnector } from './connectors/rss';
import { S3Impl } from './connectors/s3';
import { SharepointImpl } from './connectors/sharepoint';
import { SitefinityConnector } from './connectors/sitefinity';
import { SitemapConnector } from './connectors/sitemap';
import {
  baseLogoPath,
  ConnectorDefinition,
  IConnector,
  ISyncEntity,
  LogEntity,
  SearchResults,
  SyncBasicData,
} from './models';
import { SitemapCloudConnector } from './connectors/sitemap-cloud';

export type SyncServerType = 'desktop' | 'server' | 'cloud';
export const LOCAL_SYNC_SERVER = 'http://localhost:8090';
export const SYNC_SERVER_KEY = 'NUCLIA_SYNC_SERVER';
export const SYNC_SERVER_TYPE_KEY = 'NUCLIA_SYNC_SERVER_TYPE';

@Injectable({ providedIn: 'root' })
export class SyncService {
  private sdk = inject(SDKService);
  connectors: {
    [id: string]: {
      definition: ConnectorDefinition;
      instances?: { [key: string]: IConnector };
    };
  } = {
    gdrive: {
      definition: {
        id: 'gdrive',
        oauth_provider: 'google_oauth',
        title: 'Google Drive',
        logo: `${baseLogoPath}/gdrive.svg`,
        description: 'File storage and synchronization service developed by Google',
        permanentSyncOnly: true,
        cloud: true,
        factory: (settings) => new OAuthConnector('gdrive', settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    onedrive: {
      definition: {
        id: 'onedrive',
        title: 'One Drive',
        logo: `${baseLogoPath}/onedrive.svg`,
        description: 'Microsoft OneDrive file hosting service',
        permanentSyncOnly: true,
        deprecated: true,
        factory: (settings) => new OAuthConnector('onedrive', settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    sharefile: {
      definition: {
        id: 'sharefile',
        oauth_provider: 'sharefile_oauth',
        title: 'ShareFile',
        logo: `${baseLogoPath}/progress.svg`,
        description: 'Progress ShareFile service',
        permanentSyncOnly: true,
        cloud: true,
        factory: (settings) =>
          new OAuthConnector('sharefile', settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    sharepoint: {
      definition: {
        id: 'sharepoint',
        oauth_provider: 'azure_oauth',
        apikey_provider: 'azure_certificate_credentials',
        title: 'SharePoint',
        logo: `${baseLogoPath}/sharepoint.svg`,
        description: 'Microsoft Sharepoint service',
        permanentSyncOnly: true,
        cloud: true,
        factory: (settings) => new SharepointImpl(settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    'onedrive-me': {
      definition: {
        id: ONEDRIVE_CONNECTOR_ID,
        oauth_provider: 'azure_oauth',
        title: 'OneDrive',
        logo: `${baseLogoPath}/onedrive.svg`,
        description: 'Microsoft OneDrive personal file storage',
        permanentSyncOnly: true,
        cloud: true,
        factory: (settings) => new OneDriveImpl(settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    dropbox: {
      definition: {
        id: 'dropbox',
        oauth_provider: 'dropbox_oauth',
        title: 'Dropbox',
        logo: `${baseLogoPath}/dropbox.svg`,
        description: 'File storage and synchronization service developed by Dropbox',
        permanentSyncOnly: true,
        cloud: true,
        factory: (settings) => new OAuthConnector('dropbox', settings?.['id'] || '', this.config.getSyncOAuthServer()),
      },
    },
    s3: {
      definition: {
        id: 's3',
        apikey_provider: 'aws_s3_assume_role',
        title: 'AWS S3',
        logo: `${baseLogoPath}/aws.svg`,
        description: 'AWS S3 service',
        permanentSyncOnly: true,
        cloud: true,
        factory: () => new S3Impl(),
      },
    },
    'sitemap-cloud': {
      definition: {
        id: 'sitemap-cloud',
        title: 'Sitemap',
        logo: `${baseLogoPath}/sitemap.svg`,
        description: 'Upload web pages from a sitemap.xml',
        permanentSyncOnly: true,
        cloud: true,
        factory: () => new SitemapCloudConnector(),
      },
    },
    folder: { definition: FolderConnector },
    sitemap: { definition: SitemapConnector },
    confluence: { definition: ConfluenceConnector },
    rss: { definition: RSSConnector },
    sitefinity: { definition: SitefinityConnector },
  };

  connectorsObs = new BehaviorSubject(
    Object.values(this.connectors)
      .map((obj) => obj.definition)
      .filter((def) => !def.deprecated),
  ).pipe(
    switchMap((connectors) =>
      this.features.unstable.sitefinityConnector.pipe(
        map((hasSitefinityConnector) =>
          connectors.filter((connector) => hasSitefinityConnector || connector.id !== 'sitefinity'),
        ),
      ),
    ),
  );
  private _syncServer = new BehaviorSubject<{ serverUrl: string; type: SyncServerType }>({
    serverUrl: localStorage.getItem(SYNC_SERVER_KEY) || LOCAL_SYNC_SERVER,
    type: (localStorage.getItem(SYNC_SERVER_TYPE_KEY) as SyncServerType) || 'desktop',
  });
  syncServer = this._syncServer.asObservable();

  private _isServerDown = new BehaviorSubject<boolean>(true);
  private _currentSyncId = new BehaviorSubject<string | null>(null);
  private _syncCache = new BehaviorSubject<{ [id: string]: ISyncEntity }>({});
  private _cacheUpdated = new BehaviorSubject<string>(new Date().toISOString());
  private _isSyncing = new BehaviorSubject<{ [id: string]: boolean }>({});
  private _syncJobs = new BehaviorSubject<JobsPage[]>([]);

  isServerDown = this._isServerDown.asObservable();
  currentSyncId = this._currentSyncId.asObservable();
  serverHeaders = {
    token: this.sdk.nuclia.auth.getToken(true),
  };
  cacheUpdated = this._cacheUpdated.asObservable();
  isSyncing = this._isSyncing.asObservable();
  syncJobs = this._syncJobs.pipe(map((pages) => pages.reduce((acc, curr) => acc.concat(curr.items), [] as Job[])));
  hasMoreJobs = this._syncJobs.pipe(map((pages) => !!pages[pages.length - 1]?.next_cursor));
  private _useCloudSync = new BehaviorSubject<boolean>(false);
  useCloudSync = this._useCloudSync.asObservable();

  constructor(
    private http: HttpClient,
    private config: BackendConfigurationService,
    private notificationService: NotificationService,
    private features: FeaturesService,
  ) {
    forkJoin([this.syncServer.pipe(take(1)), this.features.unstable.cloudSyncService.pipe(take(1))]).subscribe(
      ([server, enabled]) => {
        if (server.type === 'cloud' && enabled) {
          this._useCloudSync.next(true);
        }
      },
    );
  }

  getConnectorDefinition(connectorId: string): ConnectorDefinition {
    return this.connectors[connectorId]?.definition;
  }

  getConnector(connector: string, instance: string): IConnector {
    const source = this.connectors[connector];
    source.instances ??= {};
    const instances = source.instances as { [key: string]: IConnector };
    if (!instances[instance]) {
      instances[instance] = source.definition.factory({ id: instance });
    }
    return instances[instance];
  }

  getConnectorIdForProvider(provider: string, driveType?: string): string | undefined {
    // "personal"/"business" = the user's own OneDrive; "documentLibrary" = a SharePoint site.
    if (
      provider === 'azure_oauth' &&
      driveType &&
      driveType !== 'documentLibrary' &&
      this.connectors[ONEDRIVE_CONNECTOR_ID]
    ) {
      return ONEDRIVE_CONNECTOR_ID;
    }
    if (provider === 'sitemap') {
      return 'sitemap-cloud';
    }
    return Object.entries(this.connectors).find(
      ([, data]) => data.definition.oauth_provider === provider || data.definition.apikey_provider === provider,
    )?.[0];
  }

  getCurrentSync(): Observable<ISyncEntity> {
    return this.currentSyncId.pipe(
      filter((id): id is string => !!id),
      switchMap((id) => this.getSync(id)),
    );
  }

  private syncConfigtoISyncEntity(config: SyncConfiguration): ISyncEntity {
    const connectorId = this.getConnectorIdForProvider(config.provider, config.drive_type);
    return {
      id: config.id,
      title: config.name,
      connectorId,
      connector: {
        name: connectorId || config.provider,
        parameters: config,
      },
      lastSyncGMT: config.last_sync_run || undefined,
      disabled: false,
      isCloud: true,
      file_filter: config.file_filter,
      labels: config.labels?.map((l) => ({ ...l, color: undefined })) as ColoredLabel[] | undefined,
      modified_time_range: config.modified_time_range,
      extract_strategy: config.extract_strategy,
    };
  }
  getSync(syncId: string): Observable<ISyncEntity> {
    const syncs = this._syncCache.getValue();
    if (syncs[syncId]) {
      return of(syncs[syncId]);
    } else if (this._useCloudSync.getValue()) {
      return this.sdk.currentKb.pipe(
        take(1),
        switchMap((kb) => kb.syncManager.getConfig(syncId)),
        map((config) => ({
          ...this.syncConfigtoISyncEntity(config),
          kbId: config.kb_id,
          connectorId: this.getConnectorIdForProvider(config.provider, config.drive_type),
        })),
        tap((entity) =>
          this._syncCache.next({
            ...this._syncCache.getValue(),
            [entity.id]: entity,
          }),
        ),
      );
    } else {
      return this.http
        .get<ISyncEntity>(`${this._syncServer.getValue().serverUrl}/sync/${syncId}`, {
          headers: this.serverHeaders,
        })
        .pipe(
          tap((sync) => {
            syncs[syncId] = sync;
            this._syncCache.next(syncs);
          }),
        );
    }
  }

  addSync(sync: ISyncEntity): Observable<void> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) =>
        this.getNucliaKey(kb).pipe(
          map((data) => ({
            ...sync,
            kb: {
              zone: this.sdk.nuclia.options.zone,
              backend: this.sdk.nuclia.options.backend,
              knowledgeBox: data.kbid,
              apiKey: data.token,
            } as NucliaOptions,
          })),
        ),
      ),
      switchMap((sync) =>
        this.http.post<void>(`${this._syncServer.getValue().serverUrl}/sync`, sync, {
          headers: this.serverHeaders,
        }),
      ),
      tap(() => {
        const syncs = this._syncCache.getValue();
        syncs[sync.id] = sync;
        this._syncCache.next(syncs);
        this._cacheUpdated.next(new Date().toISOString());
      }),
      map(() => {
        /* empty */
      }),
    );
  }

  getOAuthUrl(provider: string): Observable<string> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.createOAuthExternalConnection(provider)),
      map((res) => res.authorize_url),
    );
  }

  addExternalConnection(provider: string, credentials: ExternalConnectionCredentials): Observable<ExternalConnection> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.createExternalConnection(provider, credentials)),
    );
  }

  getExternalConnection(id: string): Observable<ExternalConnection> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.getExternalConnection(id)),
    );
  }

  resolveSite(externalConnectionId: string, siteUrl: string): Observable<StorageSite> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.resolveSite(externalConnectionId, siteUrl)),
    );
  }

  addCloudSync(config: SyncConfigurationCreate): Observable<SyncConfiguration> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.createConfig(config)),
      tap((sync) => this.updateCloudSyncCache(sync)),
    );
  }

  updateSync(syncId: string, sync: Partial<ISyncEntity>, resetLastSync?: boolean): Observable<void> {
    return this.http
      .patch<void>(
        `${this._syncServer.getValue().serverUrl}/sync/${syncId}`,
        { ...sync, lastSyncGMT: resetLastSync ? '1970-01-01' : undefined },
        {
          headers: this.serverHeaders,
        },
      )
      .pipe(
        tap(() => {
          const syncs = this._syncCache.getValue();
          syncs[syncId] = { ...syncs[syncId], ...sync };
          this._syncCache.next(syncs);
          this._cacheUpdated.next(new Date().toISOString());
        }),
      );
  }

  deleteSync(syncId: string): Observable<void> {
    return (
      this._useCloudSync.getValue()
        ? this.sdk.currentKb.pipe(
            take(1),
            switchMap((kb) => kb.syncManager.deleteConfig(syncId)),
          )
        : this.http.delete<void>(`${this._syncServer.getValue().serverUrl}/sync/${syncId}`, {
            headers: this.serverHeaders,
          })
    ).pipe(
      tap(() => {
        const syncs = this._syncCache.getValue();
        delete syncs[syncId];
        this._syncCache.next(syncs);
        this._cacheUpdated.next(new Date().toISOString());
      }),
    );
  }

  getSyncsForKB(kbId: string, useCloud: boolean): Observable<SyncBasicData[]> {
    if (useCloud) {
      return this.sdk.currentKb.pipe(
        take(1),
        switchMap((kb) =>
          kb.syncManager.getConfigs().pipe(
            map((configs) =>
              configs
                .filter((config) => config.kb_id === kbId)
                .map((config) => {
                  const connectorId = this.getConnectorIdForProvider(config.provider, config.drive_type);
                  return {
                    id: config.id,
                    kbId: config.kb_id,
                    title: config.name,
                    connectorId,
                    connector: connectorId ? this.getConnector(connectorId, config.id) : undefined,
                    lastSyncGMT: config.last_sync_run || undefined,
                    disabled: false,
                  };
                }),
            ),
          ),
        ),
      );
    } else {
      return this.isServerDown.pipe(
        switchMap((isDown) =>
          isDown
            ? of([])
            : this.http
                .get<
                  {
                    id: string;
                    title: string;
                    connector: string;
                  }[]
                >(`${this._syncServer.getValue().serverUrl}/sync/kb/${kbId}`)
                .pipe(
                  map((syncs) =>
                    syncs
                      .map((sync) => ({
                        ...sync,
                        kbId,
                        connectorId: sync.connector,
                        connector: this.getConnector(sync.connector, ''),
                      }))
                      .filter((sync) => sync.kbId === kbId),
                  ),
                ),
        ),
      );
    }
  }

  getFiles(query?: string): Observable<SearchResults> {
    return this.http.get<SearchResults>(
      `${this._syncServer.getValue().serverUrl}/sync/${this.getCurrentSyncId()}/files/search${
        query ? `?query=${query}` : ''
      }`,
    );
  }

  // TODO: support query
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  getFolders(query?: string): Observable<SearchResults> {
    return this.http.get<SearchResults>(
      `${this._syncServer.getValue().serverUrl}/sync/${this.getCurrentSyncId()}/folders`,
      {
        headers: this.serverHeaders,
      },
    );
  }

  getCloudFolders(external_connection: string, options: BrowseOptions): Observable<StorageStructure> {
    return this.sdk.currentKb.pipe(switchMap((kb) => kb.syncManager.browse(external_connection, options)));
  }

  canSelectFiles(syncId: string) {
    const sync = this._syncCache.getValue()[syncId];
    return (
      sync && !(sync.connector.name === 'sitemap' || sync.connector.name === 'folder' || sync.connector.name === 'rss')
    );
  }

  getNucliaKey(kb: WritableKnowledgeBox): Observable<{ token: string; kbid: string }> {
    return kb
      .createKeyForService(
        {
          title: 'Sync',
          role: 'SCONTRIBUTOR',
        },
        this.getExpirationDate(),
      )
      .pipe(map((token) => ({ ...token, kbid: kb.id })));
  }

  private getExpirationDate(): string {
    const date = new Date();
    date.setFullYear(date.getFullYear() + 1);
    return Math.floor(date.getTime() / 1000).toString();
  }

  serverStatus(server: string): Observable<{ running: boolean }> {
    return this.useCloudSync.pipe(
      switchMap((useCloud) =>
        useCloud
          ? of({ running: true })
          : this.http.get<{ running: boolean; logs?: string[] }>(`${server}/status`).pipe(
              catchError(() => of({ running: false, logs: ['Server down'] })),
              map((res) => {
                (res.logs || []).forEach((log) => console.log('[SERVER]', log));
                return { running: res.running };
              }),
            ),
      ),
    );
  }

  setSyncServer(serverUrl: string, type: 'desktop' | 'server' | 'cloud') {
    localStorage.setItem(SYNC_SERVER_KEY, serverUrl || '');
    localStorage.setItem(SYNC_SERVER_TYPE_KEY, type);
    this._syncServer.next({ serverUrl: serverUrl || '', type });
    if (serverUrl) {
      this.serverStatus(serverUrl).subscribe((status) => {
        this.setServerStatus(!status.running);
      });
    }
  }

  getCurrentSyncId(): string | null {
    return this._currentSyncId.getValue();
  }

  setCurrentSyncId(id: string) {
    this._currentSyncId.next(id);
  }

  clearCurrentSourceId() {
    this._currentSyncId.next(null);
  }

  getLogs(sync?: string, since?: string): Observable<LogEntity[]> {
    return this.http
      .get<
        LogEntity[]
      >(`${this._syncServer.getValue().serverUrl}/logs${sync ? '/' + sync : ''}${since ? '/' + since : ''}`)
      .pipe(
        map((logs) =>
          logs.sort((a, b) => {
            const dateComparison = compareDesc(a.createdAt, b.createdAt);
            // Make sure logs about start are always displayed before logs about finished
            if (dateComparison === 0) {
              return a.action.startsWith('start') ? 1 : -1;
            } else {
              return dateComparison;
            }
          }),
        ),
      );
  }

  updateSyncJobs(syncId: string, nextPage = false) {
    const cursor = this._syncJobs.value[this._syncJobs.value.length - 1]?.next_cursor;
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.getConfigJobs(syncId || '', { cursor: nextPage ? cursor : undefined })),
      tap((jobsPage) => {
        this._syncJobs.next(nextPage ? this._syncJobs.value.concat([jobsPage]) : [jobsPage]);
      }),
    );
  }

  clearLogs(): Observable<void> {
    return this.http.delete<void>(`${this._syncServer.getValue().serverUrl}/logs`);
  }

  getSyncServer() {
    return this._syncServer.getValue().serverUrl;
  }

  setServerStatus(isDown: boolean) {
    if (isDown && !this._isServerDown.value) {
      this.notificationService.pushNotifications([
        {
          type: 'sync-server',
          data: [],
          timestamp: new Date().toISOString(),
          unread: true,
          failure: true,
        },
      ]);
    }
    this._isServerDown.next(isDown);
  }

  triggerSync(syncId: string, resyncAll = false): Observable<void> {
    if (this._useCloudSync.getValue()) {
      return this.sdk.currentKb.pipe(
        take(1),
        switchMap((kb) => kb.syncManager.syncConfig(syncId, resyncAll)),
        switchMap(() => this.updateSyncJobs(syncId)),
        map(() => undefined),
      );
    } else {
      this._isSyncing.next({ ...this._isSyncing.value, [syncId]: true });
      const resync = resyncAll ? this.updateSync(syncId, {}, true).pipe(map(() => true)) : of(true);
      return resync.pipe(
        switchMap(() => this.http.get<void>(`${this._syncServer.getValue().serverUrl}/sync/execute/${syncId}`)),
        tap(() => this._isSyncing.next({ ...this._isSyncing.value, [syncId]: false })),
        catchError((error) => {
          console.warn(`Trigger sync failed:`, error);
          this._isSyncing.next({ ...this._isSyncing.value, [syncId]: false });
          return of();
        }),
      );
    }
  }

  updateUseCloudSync(use: boolean) {
    this._useCloudSync.next(use);
  }

  updateCloudSync(syncId: string, updates: Partial<ISyncEntity>, originalSync: ISyncEntity): Observable<void> {
    return this.sdk.currentKb.pipe(
      take(1),
      switchMap((kb) => kb.syncManager.updateConfig(syncId, this.buildCloudPatchPayload(updates, originalSync))),
      tap((config) => this.updateCloudSyncCache(config)),
      map(() => undefined),
    );
  }

  private buildCloudPatchPayload(updates: Partial<ISyncEntity>, original: ISyncEntity): SyncConfigurationUpdate {
    const payload: SyncConfigurationUpdate = {};

    // name: only include if changed
    if (updates.title !== undefined) payload.name = updates.title;

    // file_filter: send null to clear if original had it but new is empty
    if (updates.file_filter !== undefined) {
      payload.file_filter = updates.file_filter;
    } else if (original.file_filter) {
      payload.file_filter = null; // explicitly clear
    }

    // labels: send null to clear if original had any but new is empty array
    if (updates.labels !== undefined) {
      if (updates.labels.length === 0 && (original.labels?.length ?? 0) > 0) {
        payload.labels = null;
      } else if (updates.labels.length > 0) {
        payload.labels = updates.labels.map(({ labelset, label }) => ({ labelset, label }));
      }
    } else if ((original.labels?.length ?? 0) > 0) {
      payload.labels = null;
    }

    // modified_time_range: send null to clear if original had it but new is empty
    if (updates.modified_time_range !== undefined) {
      payload.modified_time_range = updates.modified_time_range;
    } else if (original.modified_time_range) {
      payload.modified_time_range = null;
    }

    // extract_strategy: send null to clear if original had it but new is empty
    if (updates.extract_strategy !== undefined) {
      payload.extract_strategy = updates.extract_strategy;
    } else if (original.extract_strategy) {
      payload.extract_strategy = null;
    }

    return payload;
  }

  private updateCloudSyncCache(config: SyncConfiguration) {
    this._syncCache.next({
      ...this._syncCache.getValue(),
      [config.id]: this.syncConfigtoISyncEntity(config),
    });
    this._cacheUpdated.next(new Date().toISOString());
  }
}
