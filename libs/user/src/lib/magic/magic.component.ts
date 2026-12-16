import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { getKnownBasePath } from '@flaps/core';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, Subject, switchMap, takeUntil } from 'rxjs';
import { getLoginErrorMessageKey } from '../login-error.util';
import { UserContainerComponent } from '../user-container/user-container.component';
import { MagicService } from './magic.service';

@Component({
  selector: 'stf-magic',
  templateUrl: './magic.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [UserContainerComponent, TranslatePipe],
})
export class MagicComponent implements OnInit, OnDestroy {
  private unsubscribeAll = new Subject<void>();

  error = '';
  private readyCameFrom = '';
  constructor(
    private magicService: MagicService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.route.queryParamMap
      .pipe(
        takeUntil(this.unsubscribeAll),
        map((params: ParamMap) => {
          const token = params.get('token');
          if (!token) {
            this.error = 'Missing token in the URL';
            this.cdr.markForCheck();
          }
          return token;
        }),
        filter((token) => !!token),
        switchMap((token) => this.magicService.validateToken(token as string)),
        switchMap((action) => this.magicService.execute(action)),
      )
      .subscribe({
        next: () => {
          if (this.magicService.readyToLogin) {
            this.readyCameFrom = this.magicService.cameFrom;
            // Account/password are already set, only the login_challenge is stale, we need user to login again;
            this.login('login.account_ready_please_login');
          }
        },
        error: (error) => {
          if (error?.tokenError) {
            const code = error.tokenError.error_code || error.tokenError.detail;
            // The backend recovers came_from for tokens that are expired/used/invite-cancelled but
            // still resolvable, so we can restart fresh at the originating app just like a stale
            // login_challenge, instead of dead-ending here.
            if (error.tokenError.came_from) {
              this.readyCameFrom = error.tokenError.came_from;
            }
            const message =
              code === 'login_challenge_expired_or_invalid'
                ? 'login.account_ready_please_login'
                : getLoginErrorMessageKey(code, 'login.token_expired', !!this.readyCameFrom);
            this.login(message);
          } else {
            this.error = 'onboarding.failed';
            this.cdr.markForCheck();
          }
        },
      });
  }

  private login(message: string) {
    // The auth app has no real OAuth client_id of its own; the flow must be (re)started from the originating app (came_from)
    // readyCameFrom always comes from the backend's own response body (sanitized server-side via
    // sanitize_came_from at token-creation time), so it's trusted as-is here, unlike
    // callback.component.ts's came_from which is decoded from a client-supplied OAuth state param.
    if (this.readyCameFrom) {
      // Strip down to the origin and the app base path (e.g. `/rag`) in case the backend ever sends came_from with another path/query.
      const cameFrom = new URL(this.readyCameFrom);
      const url = new URL(`${cameFrom.origin}${getKnownBasePath(cameFrom.pathname)}/`);
      url.searchParams.set('message', message);
      location.href = url.toString();
    } else {
      this.error = 'login.error.missing_came_from';
      this.cdr.markForCheck();
    }
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }
}
