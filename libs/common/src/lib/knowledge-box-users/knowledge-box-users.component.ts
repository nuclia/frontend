import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { TranslatePipe } from '@ngx-translate/core';
import { BackButtonComponent } from '@nuclia/sistema';
import { map } from 'rxjs';
import { UsersManageModule, UsersManageService } from '../users-manage';

@Component({
  selector: 'app-knowledge-box-users',
  template: `
    <div class="knowledge-box-users page-spacing">
      @if (contextBoxMode | async) {
        <nsi-back-button [link]="backLink | async">{{ 'generic.back_to_home' | translate }}</nsi-back-button>
      }
      @if (kb | async; as kb) {
        <app-users-manage [kb]="kb"></app-users-manage>
      } @else {
        @if (arag | async; as arag) {
          <app-users-manage [kb]="arag"></app-users-manage>
        }
      }
    </div>
  `,
  styleUrls: ['./knowledge-box-users.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UsersManageService],
  imports: [CommonModule, TranslatePipe, UsersManageModule, BackButtonComponent],
})
export class KnowledgeBoxUsersComponent {
  private sdk = inject(SDKService);
  readonly users = inject(UsersManageService);

  kb = this.sdk.currentKb;
  arag = this.sdk.currentArag;
  contextBoxMode = this.navigation.contextBoxMode;
  backLink = this.navigation.kbUrl.pipe(map((url) => `${url}/simple`));

  constructor(
    private navigation: NavigationService,
  ) {}
}
