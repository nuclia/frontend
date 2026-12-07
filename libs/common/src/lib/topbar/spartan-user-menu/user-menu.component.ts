import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
  AccountService,
  AccountVerificationService,
  BackendConfigurationService,
  BillingService,
  FeaturesService,
  NavigationService,
  NotificationService,
  SDKService,
} from '@flaps/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matBarChartRound,
  matBugReportRound,
  matCreditCardRound,
  matDeleteRound,
  matKeyRound,
  matLogoutRound,
  matNotificationsRound,
  matPackage2Round,
  matPersonRound,
  matSettingsRound,
  matSwapHorizRound,
  matUnfoldMoreRound,
  matVerifiedUserRound,
} from '@ng-icons/material-symbols/round';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Welcome } from '@nuclia/core';
import { HlmAvatarImports } from '@progress/pdp-ui-spartan/avatar';
import { HlmDropdownMenuImports } from '@progress/pdp-ui-spartan/dropdown-menu';
import { take } from 'rxjs/operators';
import { AccountDeleteComponent } from '../../account';
import { SisModalService } from '@nuclia/sistema';

interface MenuItem {
  label: string;
  icon?: string;
  items?: MenuItem[];
  action?: () => void;
  visible?: Signal<boolean | undefined>;
  rightText?: Signal<string>;
  dataCy?: string;
  destructive?: boolean;
  prependSeparator?: boolean;
  appendSeparator?: boolean;
}

@Component({
  selector: 'lib-user-menu',
  imports: [CommonModule, HlmAvatarImports, HlmDropdownMenuImports, NgIcon, TranslatePipe],
  templateUrl: './user-menu.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      matBarChartRound,
      matBugReportRound,
      matCreditCardRound,
      matDeleteRound,
      matKeyRound,
      matLogoutRound,
      matNotificationsRound,
      matPackage2Round,
      matPersonRound,
      matSettingsRound,
      matSwapHorizRound,
      matUnfoldMoreRound,
      matVerifiedUserRound,
    }),
  ],
})
export class UserMenuComponent {
  private readonly notificationService = inject(NotificationService);
  private readonly accountService = inject(AccountService);
  private readonly billing = inject(BillingService);
  private readonly features = inject(FeaturesService);
  private readonly backendConfig = inject(BackendConfigurationService);
  private readonly navigation = inject(NavigationService);
  private readonly sdk = inject(SDKService);
  private readonly router = inject(Router);
  private readonly modalService = inject(SisModalService);
  private readonly accountVerification = inject(AccountVerificationService);
  private readonly translate = inject(TranslateService);

  readonly userInfo = input<Welcome | undefined>();
  readonly openNotifications = output<void>();

  readonly avatarInfo = computed(() => ({
    email: this.userInfo()?.preferences.email || '-',
    name: this.userInfo()?.preferences.name || '-',
    initials: this.getInitials(this.userInfo()?.preferences.name || '-'),
  }));

  readonly unreadNotifications = toSignal(this.notificationService.unreadNotificationsCount, { initialValue: 0 });
  readonly hasUnread = computed(() => this.unreadNotifications() > 0);
  readonly menuAriaLabel = computed(() =>
    this.hasUnread()
      ? this.translate.instant('generic.user_menu_with_notifications', { count: this.unreadNotifications() })
      : this.translate.instant('generic.user_menu'),
  );
  readonly isRagAccount = this.accountService.isRagAccount;
  readonly isSubscribedToStripe = toSignal(this.billing.isSubscribedToStripe);
  readonly isStripeAvailable = !this.backendConfig.noStripe();
  readonly isNuaKeyAuthorized = toSignal(this.features.authorized.nuaKeys);
  readonly isAccountManager = toSignal(this.features.isAccountManager);
  readonly isContextBoxMode = toSignal(this.navigation.contextBoxMode);
  readonly isKbAdmin = toSignal(this.features.isKbAdmin);
  readonly version = this.backendConfig.getVersion();
  readonly showBillingGroup = computed(
    () => !!this.isAccountManager() && (this.isSubscribedToStripe() || this.isStripeAvailable),
  );

  readonly menuItems: MenuItem[] = [
    {
      label: 'generic.user_preferences',
      icon: 'matPersonRound',
      dataCy: 'go-to-user-preferences',
      action: () => this.goToProfile(),
    },
    {
      label: 'notification.panel.title',
      icon: 'matNotificationsRound',
      dataCy: 'open-notifications',
      action: () => this.openNotifications.emit(),
      rightText: computed(() => {
        const count = this.unreadNotifications();
        if (count === 0) return '';
        return count <= 9 ? count.toString() : '9+';
      }),
      visible: computed(() => !this.isContextBoxMode()),
    },
    {
      label: 'generic.report_bug',
      icon: 'matBugReportRound',
      action: () => this.reportBug(),
    },
    {
      label: 'navbar.account-settings',
      icon: 'matPackage2Round',
      dataCy: 'open-workspace',
      prependSeparator: true,
      visible: this.isAccountManager,
      items: [
        {
          label: 'account.consumption',
          icon: 'matBarChartRound',
          dataCy: 'go-to-consumption',
          action: () => this.goTo('home/consumption'),
        },
        {
          label: 'account.manage',
          dataCy: 'go-to-workspace-settings',
          action: () => this.goTo('home/account-settings'),
          visible: computed(() => !this.isContextBoxMode()),
        },
        {
          label: 'api-key-management.title',
          dataCy: 'go-to-api-keys',
          action: () => this.goTo('home/api-keys'),
          visible: this.isContextBoxMode,
        },
        {
          label: 'account.delete_account',
          icon: 'matDeleteRound',
          dataCy: 'delete-account',
          destructive: true,
          action: () => this.openDeleteAccount(),
          visible: this.isContextBoxMode,
        },
      ],
    },
    {
      label: 'user-menu.section.billing',
      icon: 'matCreditCardRound',
      visible: this.showBillingGroup,
      dataCy: 'open-billing',
      items: [
        {
          label: 'billing.plan-subscription',
          dataCy: 'go-to-billing',
          action: () => this.goTo('billing'),
          visible: computed(() => this.isStripeAvailable),
        },
        {
          label: 'billing.usage.label',
          dataCy: 'go-to-usage',
          action: () => this.goTo('billing/usage'),
          visible: this.isSubscribedToStripe,
        },
        {
          label: 'billing.payment_details',
          dataCy: 'go-to-checkout',
          action: () => this.goTo('billing/checkout'),
          visible: this.isSubscribedToStripe,
        },
        {
          label: 'billing.my-subscription',
          dataCy: 'go-to-my-subscription',
          action: () => this.goTo('billing/my-subscription'),
          visible: this.isSubscribedToStripe,
        },
        {
          label: 'billing.history.link',
          dataCy: 'go-to-history',
          action: () => this.goTo('billing/history'),
          visible: this.isSubscribedToStripe,
        },
      ],
    },
    {
      label: 'user-menu.section.administration',
      icon: 'matVerifiedUserRound',
      dataCy: 'open-administration',
      visible: computed(() => this.isAccountManager() && !this.isContextBoxMode()),
      items: [
        {
          label: 'account.related_kbs',
          dataCy: 'go-to-account-kbs',
          action: () => this.goTo('administration/knowledge-boxes'),
          visible: this.isRagAccount,
        },
        {
          label: 'navbar.account-retrieval-agents',
          dataCy: 'go-to-retrieval-agents',
          action: () => this.goTo('administration/retrieval-agents'),
          visible: this.isRagAccount,
        },
        {
          label: 'account.manage_users',
          dataCy: 'go-to-manage-users',
          action: () => this.goTo('administration/users'),
        },
      ],
    },
    {
      label: 'user-menu.section.configuration',
      icon: 'matSettingsRound',
      dataCy: 'open-configuration',
      visible: computed(() => this.isAccountManager() && !this.isContextBoxMode()),
      items: [
        {
          label: 'navbar.nua-keys',
          dataCy: 'go-to-nua-keys',
          action: () => this.goTo('configuration/nua'),
          visible: this.isNuaKeyAuthorized,
        },
        {
          label: 'navbar.nua-guard',
          dataCy: 'go-to-nua-guard',
          action: () => this.goTo('configuration/nua-guard'),
        },
        {
          label: 'navbar.models',
          dataCy: 'go-to-models',
          action: () => this.goTo('configuration/models'),
        },
      ],
    },
    {
      label: 'user-menu.section.administration',
      icon: 'matVerifiedUserRound',
      dataCy: 'open-administration',
      visible: computed(() => this.isContextBoxMode() && this.isKbAdmin()),
      items: [
        {
          label: 'account.manage_users',
          dataCy: 'go-to-manage-users',
          action: () => this.goToKbUsers(),
        },
      ],
    },
    {
      label: 'generic.logout',
      icon: 'matLogoutRound',
      dataCy: 'logout',
      prependSeparator: true,
      action: () => this.logout(),
    },
  ];

  ngOnInit(): void {
    this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
      if (this.accountVerification.hasPendingDelete(account.id) && this.accountVerification.isRecentlyVerified()) {
        this.accountVerification.clearPendingDelete(account.id);
        this.modalService.openModal(AccountDeleteComponent);
      }
    });
  }

  private goTo(path: string) {
    this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
      this.navigation.navigateExternal(`${this.navigation.getAccountManageUrl(account.slug)}/${path}`, {
        withFromApp: true,
      });
    });
  }

  // Account managers navigate to the preferences tab; other users go to the standalone profile page.
  private goToProfile(): void {
    this.sdk.currentAccount.pipe(take(1)).subscribe((account) => {
      if (account.can_manage_account) {
        this.navigation.navigateExternal(`${this.navigation.getAccountManageUrl(account.slug)}/home/preferences`, {
          withFromApp: true,
        });
      } else {
        this.router.navigate(['/user/profile']);
      }
    });
  }

  private goToKbUsers() {
    this.navigation.kbUrl.pipe(take(1)).subscribe((kbUrl) => {
      this.router.navigate([kbUrl + '/users']);
    });
  }

  private openDeleteAccount(): void {
    this.modalService.openModal(AccountDeleteComponent);
  }

  private logout(): void {
    this.sdk.nuclia.auth.logout();
  }

  private reportBug() {
    location.href = 'mailto:Sales.AgenticRAG@progress.com';
  }

  private getInitials(name: string): string {
    const parts = name.trim().split(/\s+/);
    return (
      parts
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || '-'
    );
  }
}
