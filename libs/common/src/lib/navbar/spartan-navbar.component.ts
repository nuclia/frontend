import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UnauthorizedFeatureDirective } from '@flaps/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAccountTreeFillRound,
  matAnalyticsFillRound,
  matBarChartFillRound,
  matChatFillRound,
  matDatabaseFillRound,
  matDatabaseSearchFillRound,
  matDescriptionFillRound,
  matExtensionFillRound,
  matGroupFillRound,
  matHistoryFillRound,
  matHomeFillRound,
  matHubFillRound,
  matKeyFillRound,
  matKeyboardArrowDownFillRound,
  matKeyboardArrowRightFillRound,
  matLabelFillRound,
  matListFillRound,
  matMonitoringFillRound,
  matReceiptLongFillRound,
  matScheduleFillRound,
  matScienceFillRound,
  matSettingsFillRound,
  matThumbUpFillRound,
  matViewKanbanFillRound,
  matWidgetsFillRound,
} from '@ng-icons/material-symbols/round';
import { TranslatePipe } from '@ngx-translate/core';
import { HlmSidebarImports } from '@progress/pdp-ui-spartan/sidebar';
import { BrandLogoComponent } from '../topbar/brand-logo.component';
import { NavbarComponent } from './navbar.component';

interface NavigationItem {
  label: string;
  path: string;
  icon: string;
  analytics: string;
  testId: string;
  permission?: 'kb-admin' | 'contributor' | 'prompt' | 'arag-admin';
  visible?: 'kb-admin' | 'remi' | 'memory' | 'widget' | 'arag-admin';
  exact?: boolean;
}

@Component({
  selector: 'stf-spartan-navbar',
  templateUrl: './spartan-navbar.component.html',
  styleUrls: ['./spartan-navbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AsyncPipe,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    UnauthorizedFeatureDirective,
    NgIcon,
    HlmSidebarImports,
    BrandLogoComponent,
  ],
  providers: [
    provideIcons({
      matAccountTreeFillRound,
      matAnalyticsFillRound,
      matBarChartFillRound,
      matChatFillRound,
      matDatabaseFillRound,
      matDatabaseSearchFillRound,
      matDescriptionFillRound,
      matExtensionFillRound,
      matGroupFillRound,
      matHistoryFillRound,
      matHomeFillRound,
      matHubFillRound,
      matKeyFillRound,
      matKeyboardArrowDownFillRound,
      matKeyboardArrowRightFillRound,
      matLabelFillRound,
      matListFillRound,
      matMonitoringFillRound,
      matReceiptLongFillRound,
      matScheduleFillRound,
      matScienceFillRound,
      matSettingsFillRound,
      matThumbUpFillRound,
      matViewKanbanFillRound,
      matWidgetsFillRound,
    }),
  ],
})
export class SpartanNavbarComponent extends NavbarComponent {
  readonly kbPrimary: NavigationItem[] = [
    {
      label: 'navbar.home',
      path: '',
      icon: 'matHomeFillRound',
      analytics: 'navbar-enter-home',
      testId: 'go-to-home',
      exact: true,
    },
    {
      label: 'navbar.data',
      path: '/data',
      icon: 'matDatabaseFillRound',
      analytics: 'navbar-enter-data',
      testId: 'go-to-data',
    },
    {
      label: 'navbar.search',
      path: '/search',
      icon: 'matDatabaseSearchFillRound',
      analytics: 'navbar-enter-search',
      testId: 'go-to-search',
    },
  ];

  readonly kbAdvanced: NavigationItem[] = [
    {
      label: 'navbar.settings',
      path: '/manage',
      icon: 'matSettingsFillRound',
      analytics: 'navbar-enter-settings',
      testId: 'go-to-settings',
      permission: 'kb-admin',
    },
    {
      label: 'navbar.ai-models',
      path: '/ai-models',
      icon: 'matScienceFillRound',
      analytics: 'navbar-enter-ai-models',
      testId: 'go-to-ai-models',
      permission: 'kb-admin',
    },
    {
      label: 'navbar.da-agents',
      path: '/tasks',
      icon: 'matAccountTreeFillRound',
      analytics: 'navbar-enter-da-agents',
      testId: 'go-to-tasks',
      permission: 'contributor',
    },
    {
      label: 'navbar.api_keys',
      path: '/keys',
      icon: 'matKeyFillRound',
      analytics: 'navbar-enter-api-keys',
      testId: 'go-to-api-keys',
      visible: 'kb-admin',
    },
    {
      label: 'navbar.classification',
      path: '/label-sets',
      icon: 'matLabelFillRound',
      analytics: 'navbar-enter-label-sets',
      testId: 'go-to-classification',
    },
    {
      label: 'generic.named-entities',
      path: '/entities',
      icon: 'matHubFillRound',
      analytics: 'navbar-enter-entities',
      testId: 'go-to-ner',
    },
    {
      label: 'navbar.rag-lab',
      path: '/rag-lab',
      icon: 'matScienceFillRound',
      analytics: 'navbar-enter-rag-lab',
      testId: 'go-to-prompt-lab',
      visible: 'kb-admin',
      permission: 'prompt',
    },
    {
      label: 'navbar.users',
      path: '/users',
      icon: 'matGroupFillRound',
      analytics: 'navbar-enter-users',
      testId: 'go-to-users',
      visible: 'kb-admin',
    },
  ];

  readonly kbMetrics: NavigationItem[] = [
    {
      label: 'navbar.metrics.remi-analytics',
      path: '/metrics/remi-analytics',
      icon: 'matAnalyticsFillRound',
      analytics: 'navbar-enter-remi-analytics',
      testId: 'go-to-remi-analytics',
      visible: 'remi',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.usage-analytics',
      path: '/metrics/usage-analytics',
      icon: 'matMonitoringFillRound',
      analytics: 'navbar-enter-usage-analytics',
      testId: 'go-to-usage-analytics',
      visible: 'remi',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.cost-token-usage',
      path: '/metrics/tokens-and-time-usage',
      icon: 'matReceiptLongFillRound',
      analytics: 'navbar-enter-tokens-and-time-usage',
      testId: 'go-to-cost-token',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.user-feedback',
      path: '/metrics/user-feedback',
      icon: 'matThumbUpFillRound',
      analytics: 'navbar-enter-user-feedback',
      testId: 'go-to-user-feedback',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.resource-activity',
      path: '/metrics/resource-activity',
      icon: 'matScheduleFillRound',
      analytics: 'navbar-enter-resource-activity',
      testId: 'go-to-resource-activity',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.search-activity',
      path: '/metrics/search-activity',
      icon: 'matHistoryFillRound',
      analytics: 'navbar-enter-search-activity',
      testId: 'go-to-search-activity',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.chat-activity',
      path: '/metrics/chat-activity',
      icon: 'matChatFillRound',
      analytics: 'navbar-enter-chat-activity',
      testId: 'go-to-chat-activity',
      permission: 'contributor',
    },
    {
      label: 'navbar.metrics.detailed-logs',
      path: '/metrics/detailed',
      icon: 'matDescriptionFillRound',
      analytics: 'navbar-enter-detailed-logs',
      testId: 'go-to-detailed-logs',
      permission: 'contributor',
    },
  ];

  readonly aragPrimary: NavigationItem[] = [
    {
      label: 'navbar.agent.workflows',
      path: '/workflows',
      icon: 'matViewKanbanFillRound',
      analytics: 'navbar-enter-workflows',
      testId: 'go-to-agent-workflow',
      permission: 'arag-admin',
    },
    {
      label: 'navbar.agent.sessions-list',
      path: '/sessions',
      icon: 'matListFillRound',
      analytics: 'navbar-enter-sessions',
      testId: 'go-to-sessions',
      visible: 'memory',
    },
    {
      label: 'navbar.agent.drivers',
      path: '/sources',
      icon: 'matExtensionFillRound',
      analytics: 'navbar-enter-drivers',
      testId: 'go-to-drivers-page',
      permission: 'arag-admin',
      exact: true,
    },
    {
      label: 'search.title',
      path: '/search',
      icon: 'matDatabaseSearchFillRound',
      analytics: 'navbar-enter-arag-with-memory-search',
      testId: 'go-to-search',
      visible: 'memory',
    },
    {
      label: 'search.widgets.title',
      path: '/widgets',
      icon: 'matWidgetsFillRound',
      analytics: 'navbar-enter-rao-widgets',
      testId: 'go-to-widget',
      visible: 'widget',
      permission: 'arag-admin',
    },
  ];

  readonly aragAdvanced: NavigationItem[] = [
    {
      label: 'navbar.settings',
      path: '/manage',
      icon: 'matSettingsFillRound',
      analytics: 'navbar-enter-rao-settings',
      testId: 'go-to-settings',
      permission: 'arag-admin',
    },
    {
      label: 'navbar.activity',
      path: '/activity',
      icon: 'matHistoryFillRound',
      analytics: 'navbar-enter-rao-activity',
      testId: 'go-to-activity-log',
      visible: 'arag-admin',
    },
    {
      label: 'navbar.api_keys',
      path: '/keys',
      icon: 'matKeyFillRound',
      analytics: 'navbar-enter-rao-api-keys',
      testId: 'go-to-api-keys',
      visible: 'arag-admin',
    },
    {
      label: 'navbar.users',
      path: '/users',
      icon: 'matGroupFillRound',
      analytics: 'navbar-enter-rao-users',
      testId: 'go-to-users',
      visible: 'arag-admin',
    },
  ];

  isVisible(
    item: NavigationItem,
    kbAdmin: boolean,
    remi: boolean,
    memory: boolean,
    widget: boolean,
    aragAdmin: boolean,
  ): boolean {
    switch (item.visible) {
      case 'kb-admin':
        return kbAdmin;
      case 'remi':
        return remi;
      case 'memory':
        return memory;
      case 'widget':
        return widget;
      case 'arag-admin':
        return aragAdmin;
      default:
        return true;
    }
  }

  isEnabled(
    item: NavigationItem,
    kbAdmin: boolean,
    contributor: boolean,
    prompt: boolean,
    aragAdmin: boolean,
  ): boolean {
    switch (item.permission) {
      case 'kb-admin':
        return kbAdmin;
      case 'contributor':
        return contributor;
      case 'prompt':
        return prompt;
      case 'arag-admin':
        return aragAdmin;
      default:
        return true;
    }
  }
}
