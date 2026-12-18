import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SDKService, SelectAccountKbService, UserService } from '@flaps/core';
import { PaButtonModule, PaIconModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Account } from '@nuclia/core';
import { SisToastService } from '@nuclia/sistema';
import { combineLatest, filter, from, map, switchMap, take } from 'rxjs';

// Security boundary: fixed allowlist of local origins allowed to receive a live token here.
// Keep it a literal list — never derive it from the request — to avoid an open redirect.
const AUTHORIZED_REDIRECTS = new Set([
  'http://localhost:4200',
  'http://localhost:4200/rag',
  'http://localhost:4300',
  'http://localhost:4300/admin',
]);
const AUTHORIZED_REDIRECTS_REGEX = [/^chrome-extension:\/\/[a-z]+\/options\/options\.html$/];

@Component({
  templateUrl: './redirect.component.html',
  styleUrls: ['./redirect.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PaButtonModule, PaIconModule, TranslatePipe, PaTogglesModule],
})
export class RedirectComponent {
  fromChromeExtension = false;
  fromMarketPlace = false;
  isValidToken = combineLatest([this.sdk.nuclia.auth.isAuthenticated(), this.userService.userInfo]).pipe(
    map(([authenticated, userInfo]) => !!(authenticated && userInfo)),
  );
  token = this.sdk.nuclia.auth.getToken();
  displayToken = this.route.queryParamMap.pipe(map((params) => params.get('display') === 'token'));
  copied = false;
  accounts: Account[] = [];
  selectedAccount = '';
  marketplace_callback_url = '';

  constructor(
    private sdk: SDKService,
    private userService: UserService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private toaster: SisToastService,
    private selectAccountService: SelectAccountKbService,
  ) {
    this.isValidToken
      .pipe(
        filter((valid) => valid),
        take(1),
        switchMap(() => this.route.queryParams.pipe(take(1))),
      )
      .subscribe((params) => {
        if (params['fromExtension']) {
          this.fromChromeExtension = true;
        }
        this.marketplace_callback_url = params['marketplace_callback_url'];
        if (this.marketplace_callback_url) {
          this.fromMarketPlace = true;
          this.selectAccountService
            .loadAccounts()
            .pipe(take(1))
            .subscribe((accounts) => {
              this.accounts = accounts || [];
              this.cdr.markForCheck();
            });
        }
        let redirectUrl: string = params['redirect'] || '';
        if (redirectUrl) {
          const matchRegex = AUTHORIZED_REDIRECTS_REGEX.some((regex) => regex.test(redirectUrl));
          if (!matchRegex && !AUTHORIZED_REDIRECTS.has(redirectUrl)) {
            console.warn('Redirect URL not authorized');
            return;
          }
          redirectUrl += redirectUrl.includes('?') ? '&' : '?';
          const tokens = `access_token=${this.sdk.nuclia.auth.getToken()}&refresh_token=${this.sdk.nuclia.auth.getRefreshToken()}`;
          location.href = redirectUrl + tokens;
        }
        this.cdr.markForCheck();
      });
  }

  copy() {
    navigator.clipboard.writeText(this.token);
    this.copied = true;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.copied = false;
      this.cdr.markForCheck();
    }, 2000);
  }

  callbackToMarketplace() {
    from(
      fetch(this.marketplace_callback_url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.sdk.nuclia.auth.getToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ account_id: this.selectedAccount }),
      }),
    ).subscribe((res) => {
      if (res.ok) {
        this.toaster.success('redirect.marketplace.success');
      } else {
        this.toaster.error('redirect.marketplace.error');
      }
    });
  }
}
