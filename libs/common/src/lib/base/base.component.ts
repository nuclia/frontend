import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationService, NotificationsPanelComponent } from '@flaps/core';
import { TranslatePipe } from '@ngx-translate/core';
import { TopbarComponent } from '../topbar/topbar.component';
import { DashboardLayoutService } from './dashboard-layout/dashboard-layout.service';

@Component({
  selector: 'app-base',
  templateUrl: './base.component.html',
  styleUrls: ['./base.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TopbarComponent, RouterOutlet, NotificationsPanelComponent, TranslatePipe],
})
export class BaseComponent implements OnInit {
  private notificationService = inject(NotificationService);
  spartanSidebarVisible = inject(DashboardLayoutService).spartanSidebarVisible;

  isNotificationPanelOpen = false;

  ngOnInit() {
    this.notificationService.startListening();
  }

  skipToMain(event: Event) {
    event.preventDefault();
    const main = document.getElementById('dashboard-main');
    main?.scrollIntoView({ behavior: 'smooth' });
    main?.focus();
  }
}
