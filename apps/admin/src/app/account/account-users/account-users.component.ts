import { AsyncPipe, KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { getAppBaseUrl, LowerCaseInputDirective, NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  PaButtonModule,
  PaDropdownModule,
  PaIconModule,
  PaTableModule,
  PaTextFieldModule,
  PaTooltipModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Account,
  AccountRoles,
  AccountUsersPayload,
  FullAccountUser,
  InviteAccountUserPayload,
  PendingInvitation,
} from '@nuclia/core';
import { DropdownButtonComponent, SisModalService, SisToastService } from '@nuclia/sistema';
import { combineLatest, forkJoin, Observable, of, Subject, take } from 'rxjs';
import { catchError, filter, map, switchMap, takeUntil, tap } from 'rxjs/operators';

@Component({
  selector: 'app-account-users',
  templateUrl: './account-users.component.html',
  styleUrls: ['./account-users.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PaButtonModule,
    FormsModule,
    ReactiveFormsModule,
    PaTextFieldModule,
    LowerCaseInputDirective,
    PaDropdownModule,
    PaTableModule,
    DropdownButtonComponent,
    PaTooltipModule,
    PaIconModule,
    AsyncPipe,
    KeyValuePipe,
    TranslatePipe,
  ],
})
export class AccountUsersComponent implements OnDestroy, OnInit {
  private sdk = inject(SDKService);
  account?: Account;
  users: FullAccountUser[] = [];
  invitations: PendingInvitation[] = [];
  form = new FormGroup({
    email: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    role: new FormControl<AccountRoles>('AMEMBER', { nonNullable: true, validators: [Validators.required] }),
  });

  roles: AccountRoles[] = ['AMEMBER', 'AOWNER'];
  roleTranslations: { [role: string]: string } = {
    AOWNER: 'generic.owner',
    AMEMBER: 'generic.member',
  };

  account$ = this.sdk.currentAccount;
  currentKb = this.sdk.currentKb;
  canAddUsers = this.account$.pipe(
    map((account) => account!.max_users == null || (account!.current_users || 0) < account!.max_users),
  );
  showKbUsersCta = combineLatest([this.account$, this.currentKb]).pipe(
    map(([, kb]) => !!kb?.slug && !!(kb.admin || kb.contrib)),
  );

  unsubscribeAll = new Subject<void>();

  get email() {
    return this.form.controls.email.value;
  }

  constructor(
    private translate: TranslateService,
    private navigation: NavigationService,
    private toaster: SisToastService,
    private cdr: ChangeDetectorRef,
    private modalService: SisModalService,
  ) {}

  ngOnInit() {
    this.account$
      .pipe(
        tap((account) => {
          this.account = account;
        }),
        switchMap((account) => this.updateUsers(account)),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe(() => this.cdr.markForCheck());
  }

  isItMe(userId?: string) {
    return this.sdk.nuclia.auth.getJWTUser()?.sub === userId;
  }

  updateUsers(account: Account): Observable<void> {
    return forkJoin([
      this.sdk.nuclia.db.getAccountUsers(account.slug),
      this.sdk.nuclia.db.getAccountInvitations(account.id).pipe(catchError(() => of([]))),
    ]).pipe(
      map(([users, pendingInvitations]) => {
        this.users = users;
        this.invitations = pendingInvitations;
        this.cdr.markForCheck();
      }),
    );
  }

  addUser() {
    const data: InviteAccountUserPayload = { ...this.form.getRawValue(), came_from: getAppBaseUrl() };
    this.sdk.nuclia.db.inviteToAccount(this.account!.slug, data).subscribe(() => {
      this.toaster.success(this.translate.instant('account.invited_user', { user: this.email }));
      this.form.patchValue({ email: '', role: 'AMEMBER' });
      this.form.markAsPristine();
      this.cdr.markForCheck();
    });
  }

  goToCurrentKbUsers(): void {
    combineLatest([this.account$.pipe(take(1)), this.currentKb.pipe(take(1))])
      .pipe(filter(([, kb]) => !!kb?.slug && !!(kb.admin || kb.contrib)))
      .subscribe(([account, kb]) => {
        this.sdk.nuclia.options.zone = kb.zone;
        this.sdk.nuclia.options.knowledgeBox = kb.id;
        this.navigation.navigateExternal(this.navigation.getKbUsersUrl(account.slug, kb.slug!));
      });
  }

  changeRole(user: FullAccountUser, role: string): void {
    if (role === 'AMEMBER') {
      this._changeRole(user, role)
        .pipe(
          switchMap(() => this.account$.pipe(take(1))),
          switchMap((account) => this.updateUsers(account)),
        )
        .subscribe();
    } else {
      this.modalService
        .openConfirm({
          title: 'account.admin.make_admin',
          description: 'account.admin.warning',
        })
        .onClose.pipe(
          switchMap((result) => (result ? this._changeRole(user, role as AccountRoles) : of(null))),
          switchMap(() => this.account$.pipe(take(1))),
          switchMap((account) => this.updateUsers(account)),
          takeUntil(this.unsubscribeAll),
        )
        .subscribe();
    }
  }

  deleteUserConfirm(user: FullAccountUser): void {
    this.translate
      .get('account.delete_user_warning', { username: `${user.name} (${user.email})` })
      .pipe(
        switchMap(
          (message) =>
            this.modalService.openConfirm({
              title: 'account.delete_user',
              description: message,
              confirmLabel: 'generic.delete',
              isDestructive: true,
            }).onClose,
        ),
        filter((confirm) => !!confirm),
        switchMap(() => this.deleteUser(user)),
        switchMap(() => this.account$.pipe(take(1))),
        switchMap((account) =>
          this.updateUsers(account).pipe(switchMap(() => this.sdk.nuclia.db.getAccount(account.slug))),
        ),
      )
      .subscribe((account) => (this.sdk.account = account));
  }

  private _changeRole(user: FullAccountUser, role: AccountRoles): Observable<void> {
    const users: AccountUsersPayload = {
      add: [{ id: user.id, role: role }],
    };
    return this.sdk.nuclia.db.setAccountUsers(this.account!.slug, users);
  }

  deleteUser(user: FullAccountUser): Observable<void> {
    const users: AccountUsersPayload = {
      delete: [user.id],
    };
    return this.sdk.nuclia.db.setAccountUsers(this.account!.slug, users);
  }

  deleteInvitation(invite: PendingInvitation) {
    this.account$
      .pipe(
        take(1),
        switchMap((account) => this.sdk.nuclia.db.deleteAccountInvitation(account.id, invite.email)),
        tap(() =>
          this.toaster.success(this.translate.instant('account.toast.delete-invite-success', { email: invite.email })),
        ),
        catchError(() => {
          this.toaster.error(this.translate.instant('account.toast.delete-invite-failure', { email: invite.email }));
          return of();
        }),
        switchMap(() => this.account$.pipe(take(1))),
        switchMap((account) =>
          this.updateUsers(account).pipe(switchMap(() => this.sdk.nuclia.db.getAccount(account.slug))),
        ),
      )
      .subscribe((account) => (this.sdk.account = account));
  }

  ngOnDestroy() {
    this.unsubscribeAll.next();
    this.unsubscribeAll.complete();
  }
}
