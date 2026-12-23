import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params } from '@angular/router';
import { SDKService } from '@progress/pdp-app-core';
import { AuthService } from '@progress/pdp-auth';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { UserService } from './user.service';

describe('UserService', () => {
  const document = { baseURI: 'https://platform.example.com/admin/', location: { href: '' } };
  const route: { snapshot: { queryParams: Params } } = { snapshot: { queryParams: {} } };
  const authService = { setNextParams: vi.fn(), setNextUrl: vi.fn() };
  const getWelcome = vi.fn();

  beforeEach(() => {
    document.location.href = document.baseURI;
    route.snapshot.queryParams = {};
    getWelcome.mockReset().mockReturnValue(of(null));
    authService.setNextParams.mockClear();
    authService.setNextUrl.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: document },
        { provide: ActivatedRoute, useValue: route },
        {
          provide: SDKService,
          useValue: {
            nuclia: {
              auth: {
                logout: vi.fn(),
                isAuthenticated: () => of(false),
              },
              db: { getWelcome },
            },
          },
        },
        { provide: AuthService, useValue: authService },
      ],
    });
  });

  async function failWelcomeAt(path: string, queryParams: Record<string, string>) {
    document.location.href = new URL(`${path}?${new URLSearchParams(queryParams)}`, document.baseURI).href;
    route.snapshot.queryParams = queryParams;
    getWelcome.mockReturnValue(throwError(() => new TypeError('Failed to fetch')));

    await firstValueFrom(TestBed.inject(UserService).updateWelcome(), { defaultValue: undefined });
  }

  it('should be created', () => {
    const service: UserService = TestBed.inject(UserService);
    expect(service).toBeTruthy();
  });

  it('does not save the OAuth callback or its query params when welcome fails', async () => {
    await failWelcomeAt('/admin/user/callback', { code: 'test-code', state: 'test-state' });

    expect(authService.setNextUrl).not.toHaveBeenCalled();
    expect(authService.setNextParams).not.toHaveBeenCalled();
  });

  it('saves the app-relative path and query params on an Admin page when welcome fails', async () => {
    const queryParams = { tab: 'members' };
    await failWelcomeAt('/admin/at/test-account/administration/users', queryParams);

    expect(authService.setNextUrl).toHaveBeenCalledWith('/at/test-account/administration/users');
    expect(authService.setNextParams).toHaveBeenCalledWith(queryParams);
  });
});
