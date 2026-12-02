import { computed, Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class DashboardLayoutService {
  private _collapsedNav = signal(false);
  private _spartanSidebarVisible = signal(false);
  collapsedNav = computed(() => this._collapsedNav());
  spartanSidebarVisible = this._spartanSidebarVisible.asReadonly();

  setSpartanSidebarVisible(visible: boolean) {
    this._spartanSidebarVisible.set(visible);
  }

  toggleNav() {
    this._collapsedNav.set(!this._collapsedNav());
  }

  expandNav() {
    this._collapsedNav.set(false);
  }
}
