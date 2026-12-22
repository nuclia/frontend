import type { Mock } from 'vitest';
import { AsyncPipe } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AccountVerificationService, NavigationService, UserService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { ModalConfig, ModalRef } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { SisToastService } from '@nuclia/sistema';
import { MockProvider } from 'ng-mocks';
import { of, throwError } from 'rxjs';
import { AccountDeleteComponent } from './account-delete.component';

function makeModalRef(): ModalRef {
  return new ModalRef({ id: 0, config: new ModalConfig() });
}

describe('AccountDeleteComponent', () => {
  let component: AccountDeleteComponent;
  let fixture: ComponentFixture<AccountDeleteComponent>;
  let modalRef: ModalRef;

  // Default mock values — overridden per-test where needed
  const mockAccount = { slug: 'test-account' };
  let deleteAccountMock: Mock;
  let deleteAuthenticatedUserMock: Mock;
  let verificationService: {
    supportsForceReauth: Mock;
    isRecentlyVerified: Mock;
    forceReauth: Mock;
    requestEmailOtp: Mock;
    hasPendingDelete: Mock;
    clearPendingDelete: Mock;
  };

  beforeEach(async () => {
    modalRef = makeModalRef();
    deleteAccountMock = vi.fn().mockReturnValue(of(undefined));
    deleteAuthenticatedUserMock = vi.fn().mockReturnValue(of(undefined));

    verificationService = {
      supportsForceReauth: vi.fn().mockReturnValue(false),
      isRecentlyVerified: vi.fn().mockReturnValue(false),
      forceReauth: vi.fn(),
      requestEmailOtp: vi.fn().mockReturnValue(of(undefined)),
      hasPendingDelete: vi.fn().mockReturnValue(false),
      clearPendingDelete: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AccountDeleteComponent],
      providers: [
        { provide: ModalRef, useValue: modalRef },
        MockProvider(SDKService, {
          currentAccount: of(mockAccount as any),
          cleanAccount: vi.fn(),
          nuclia: {
            db: {
              getWelcome: vi.fn().mockReturnValue(of({ accounts: [] })),
              deleteAccount: deleteAccountMock,
            },
            auth: {
              deleteAuthenticatedUser: deleteAuthenticatedUserMock,
            },
          } as any,
        }),
        MockProvider(UserService, {
          userPrefs: of({ email: 'test@example.com' } as any),
          updateWelcome: vi.fn().mockReturnValue(of(undefined)),
        }),
        MockProvider(NavigationService, {
          getAccountSelectUrl: vi.fn().mockReturnValue('/select-account'),
        }),
        MockProvider(Router),
        MockProvider(SisToastService, { error: vi.fn(), success: vi.fn() }),
        { provide: AccountVerificationService, useValue: verificationService },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    })
      .overrideComponent(AccountDeleteComponent, {
        set: {
          imports: [AsyncPipe, TranslatePipe],
          schemas: [CUSTOM_ELEMENTS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AccountDeleteComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  // ─── ngOnInit — secure verification paths ───────────────────────────────────

  describe('secure verification', () => {
    describe('reauth path — recent verification', () => {
      it('sets step to "confirm" when supportsForceReauth is true and isRecentlyVerified is true', () => {
        verificationService.supportsForceReauth.mockReturnValue(true);
        verificationService.isRecentlyVerified.mockReturnValue(true);

        fixture.detectChanges(); // triggers ngOnInit

        expect(component.step()).toBe('confirm');
      });
    });

    describe('reauth path — expired verification', () => {
      it('set step to "reauth" when supportsForceReauth is true but isRecentlyVerified is false', () => {
        verificationService.supportsForceReauth.mockReturnValue(true);
        verificationService.isRecentlyVerified.mockReturnValue(false);

        fixture.detectChanges(); // triggers ngOnInit

        expect(component.step()).toBe('reauth');
      });
    });

    describe('OTP path', () => {
      it('sets step to "otp" when supportsForceReauth returns false', () => {
        verificationService.supportsForceReauth.mockReturnValue(false);

        fixture.detectChanges(); // triggers ngOnInit

        expect(component.step()).toBe('otp');
      });
    });

    // ─── requestOtp ────────────────────────────────────────────────────────────

    describe('requestOtp()', () => {
      beforeEach(() => {
        fixture.detectChanges();
      });

      it('sets otpSent to true and otpSending to false on success', () => {
        verificationService.requestEmailOtp.mockReturnValue(of(undefined));

        component.requestOtp();
        fixture.detectChanges();

        expect(component.otpSent()).toBe(true);
        expect(component.otpSending()).toBe(false);
      });

      it('sets otpError to true and otpSending to false on error', () => {
        verificationService.requestEmailOtp.mockReturnValue(throwError(() => new Error('otp failed')));

        component.requestOtp();
        fixture.detectChanges();

        expect(component.otpError()).toBe(true);
        expect(component.otpSending()).toBe(false);
      });
    });

    // ─── delete ────────────────────────────────────────────────────────────────

    describe('delete()', () => {
      beforeEach(() => {
        verificationService.supportsForceReauth.mockReturnValue(false);
        fixture.detectChanges();
      });

      it('calls deleteAccount with the otp code when otpCode is set', () => {
        component.otpCode.set('123456');

        component.delete();

        expect(deleteAccountMock).toHaveBeenCalledWith(mockAccount.slug, '123456');
      });

      it('sets loading to false on delete error', () => {
        deleteAccountMock.mockReturnValue(throwError(() => new Error('delete failed')));

        component.delete();

        expect(component.loading()).toBe(false);
        expect(TestBed.inject(SisToastService).error).toHaveBeenCalledWith('account.delete.error');
      });
    });
  });
});
