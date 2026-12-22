import { inject, Injectable } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Welcome } from '@nuclia/core';
import { SDKService } from '@progress/pdp-app-core';
import { AuthService } from '@progress/pdp-auth';
import { BehaviorSubject, catchError, EMPTY, filter, map, Observable, switchMap } from 'rxjs';
import { getPathWithoutBase } from '../utils/base-path';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private route = inject(ActivatedRoute);
  private sdk = inject(SDKService);
  private authService = inject(AuthService);

  private userInfoSubject = new BehaviorSubject<Welcome | undefined>(undefined);
  readonly userInfo = this.userInfoSubject.asObservable();
  readonly userPrefs = this.userInfoSubject.pipe(map((user) => user?.preferences));
  readonly userType = this.userPrefs.pipe(map((pref) => pref?.type));
  readonly hasOwnAccount = this.userInfo.pipe(map((info) => (info?.dependant_accounts.length || 0) > 0));

  constructor() {
    this.sdk.nuclia.auth
      .isAuthenticated()
      .pipe(
        filter((yes) => yes),
        switchMap(() => this.updateWelcome()),
      )
      .subscribe();
  }

  updateWelcome(): Observable<void> {
    return this.sdk.nuclia.db.getWelcome().pipe(
      catchError((error) => {
        this.authService.setNextParams(this.route.snapshot.queryParams);
        this.authService.setNextUrl(getPathWithoutBase(window.location.href));
        if (error?.status === 401) {
          // TODO: This code is unreachable because CORS headers are missing in 401 responses
          this.sdk.nuclia.auth.logout();
        }
        return EMPTY;
      }),
      map((welcome) => {
        this.userInfoSubject.next(welcome);
      }),
    );
  }
}
