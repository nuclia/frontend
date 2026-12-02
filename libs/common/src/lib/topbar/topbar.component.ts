import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { NavigationService, UserService } from '@flaps/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HlmSidebarImports } from '@progress/pdp-ui-spartan/sidebar';
import { BrandLogoComponent } from './brand-logo.component';
import { KbSwitchComponent } from './kb-switch/kb-switch.component';
import { PlanStatusComponent } from './plan-status/plan-status.component';
import { UserMenuComponent } from './user-menu/user-menu.component';

@Component({
  selector: 'app-topbar',
  templateUrl: './topbar.component.html',
  styleUrls: ['./topbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    KbSwitchComponent,
    PlanStatusComponent,
    UserMenuComponent,
    BrandLogoComponent,
    AsyncPipe,
    TranslatePipe,
    HlmSidebarImports,
  ],
})
export class TopbarComponent {
  @Input() spartanSidebar = false;
  @Output() openNotificationPanel = new EventEmitter<void>();

  userInfo = this.userService.userInfo;

  inAdminApp = this.navigationService.inAdminApp;
  showKbSwitch =
    !this.inAdminApp || this.navigationService.fromApp('rao') || this.navigationService.fromApp('dashboard');

  constructor(
    private userService: UserService,
    private navigationService: NavigationService,
  ) {}
}
