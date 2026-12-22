import { TestBed } from '@angular/core/testing';
import { SDKService } from '@progress/pdp-app-core';
import { AuthService } from '@progress/pdp-auth';
import { of } from 'rxjs';

import { RouterModule } from '@angular/router';
import { UserService } from './user.service';

describe('UserService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [RouterModule.forRoot([])],
      providers: [
        {
          provide: SDKService,
          useValue: {
            nuclia: {
              auth: {
                logout: () => {
                  /* empty */
                },
                isAuthenticated: () => of(null),
              },
              db: { getWelcome: () => of(null) },
              options: { standalone: false },
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            setNextParams: () => {
              /* empty */
            },
            setNextUrl: () => {
              /* empty */
            },
          },
        },
      ],
    }),
  );

  it('should be created', () => {
    const service: UserService = TestBed.inject(UserService);
    expect(service).toBeTruthy();
  });
});
