import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AccountVerificationService, NavigationService, UserService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { ModalRef, PaButtonModule, PaModalModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { map, shareReplay, switchMap, take, tap } from 'rxjs';
import { OtpInputComponent } from './otp-input/otp-input.component';

@Component({
  selector: 'app-account-delete',
  imports: [
    AsyncPipe,
    TranslatePipe,
    PaModalModule,
    PaButtonModule,
    PaTogglesModule,
    SpinnerComponent,
    OtpInputComponent,
  ],
  templateUrl: './account-delete.component.html',
  styleUrls: ['./account-delete.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountDeleteComponent implements OnInit {
  private sdk = inject(SDKService);
  loading = signal(false);
  deleteAccount = signal(false);
  keepUser = signal<'yes' | 'no' | undefined>(undefined);
  account = this.sdk.currentAccount;
  canKeepUser = this.sdk.nuclia.db.getWelcome().pipe(
    map((welcome) => welcome.accounts.length > 1),
    shareReplay(1),
  );
  userEmail$ = this.user.userPrefs.pipe(map((prefs) => prefs?.email ?? ''));

  step = signal<'otp' | 'confirm' | 'reauth'>('confirm');
  otpCode = signal<string | undefined>(undefined);
  otpSent = signal(false);
  otpSending = signal(false);
  otpError = signal(false);

  constructor(
    public modal: ModalRef,
    private toaster: SisToastService,
    private router: Router,
    private navigation: NavigationService,
    private user: UserService,
    private accountVerification: AccountVerificationService,
    private destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    if (this.accountVerification.supportsForceReauth()) {
      if (this.accountVerification.isRecentlyVerified()) {
        this.step.set('confirm');
      } else {
        this.step.set('reauth');
      }
    } else {
      this.step.set('otp');
    }
  }

  requestOtp(): void {
    this.otpSending.set(true);
    this.otpError.set(false);
    this.accountVerification
      .requestEmailOtp()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.otpSent.set(true);
          this.otpSending.set(false);
        },
        error: () => {
          this.otpError.set(true);
          this.otpSending.set(false);
        },
      });
  }

  onOtpComplete(code: string): void {
    this.otpCode.set(code);
  }

  onOtpChange(value: string): void {
    if (value.length < 6) {
      this.otpCode.set(undefined);
    }
  }

  advanceToConfirm(): void {
    this.step.set('confirm');
  }

  forceReauth() {
    this.modal.close();
    this.account.pipe(take(1)).subscribe((account) => {
      this.accountVerification.forceReauth(window.location.href, account.id);
    });
  }

  delete(): void {
    this.loading.set(true);
    const keepUser = this.keepUser() === 'yes';
    const otpCode = this.otpCode();
    let accountDeleted = false;

    this.account
      .pipe(
        take(1),
        switchMap((account) => this.sdk.nuclia.db.deleteAccount(account.slug, otpCode)),
        tap(() => {
          accountDeleted = true;
          this.sdk.cleanAccount();
        }),
        switchMap(() => (keepUser ? this.user.updateWelcome() : this.sdk.nuclia.auth.deleteAuthenticatedUser())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          if (keepUser) {
            this.toaster.success('account.delete.success');
            this.router.navigate([this.navigation.getAccountSelectUrl()]);
          } else {
            this.router.navigate(['/farewell']);
          }
          this.modal.close();
        },
        error: (error) => {
          if (!keepUser && error?.status === 409) {
            this.toaster.error('account.delete.user_sole_owner_error');
          } else {
            this.toaster.error('account.delete.error');
          }
          if (accountDeleted) {
            this.router.navigate([this.navigation.getAccountSelectUrl()]);
            this.modal.close();
          } else {
            this.loading.set(false);
          }
        },
      });
  }
}
