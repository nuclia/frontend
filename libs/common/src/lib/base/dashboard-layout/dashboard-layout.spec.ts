import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AccountService,
  AccountVerificationService,
  BackendConfigurationService,
  BillingService,
  FeaturesService,
  NavigationService,
  NotificationService,
  ResourceHandlingBannerComponent,
  SDKService,
  UploadEventService,
  UploadService,
} from '@flaps/core';
import { InfoCardComponent, SisModalService } from '@nuclia/sistema';
import { HlmSidebarService } from '@progress/pdp-ui-spartan/sidebar';
import { SvgIconRegistryService } from 'angular-svg-icon';
import { MockComponent, MockProvider } from 'ng-mocks';
import { of } from 'rxjs';
import { NavbarComponent } from '../../navbar/navbar.component';
import { SpartanNavbarComponent } from '../../navbar/spartan-navbar.component';
import { UserMenuComponent } from '../../topbar/user-menu/user-menu.component';
import { UploadBarComponent } from '../../upload/upload-bar/upload-bar.component';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { DashboardLayoutService } from './dashboard-layout.service';

describe('Dashboard navigation shell', () => {
  async function render(inDashboard: boolean, contextBoxMode = false) {
    await TestBed.configureTestingModule({
      imports: [DashboardLayoutComponent],
      providers: [
        provideRouter([]),
        {
          provide: NavigationService,
          useValue: {
            inDashboard,
            inAdminApp: false,
            contextBoxMode: of(contextBoxMode),
            inArag: () => of(false),
            kbUrl: of('/kb'),
            isOnKbHome$: of(false),
          },
        },
        {
          provide: UploadService,
          useValue: {
            progress: of({ completed: true }),
            barDisabled: of(false),
            pendingResourcesLimitExceeded: of(false),
          },
        },
        { provide: UploadEventService, useValue: { showOnboardingBanner$: of(false) } },
        { provide: SDKService, useValue: { currentAccount: of({ can_manage_account: false }) } },
        { provide: SisModalService, useValue: {} },
      ],
    })
      .overrideComponent(DashboardLayoutComponent, {
        remove: {
          imports: [
            NavbarComponent,
            SpartanNavbarComponent,
            UploadBarComponent,
            InfoCardComponent,
            ResourceHandlingBannerComponent,
          ],
        },
        add: {
          imports: [
            MockComponent(NavbarComponent),
            MockComponent(SpartanNavbarComponent),
            MockComponent(UploadBarComponent),
            MockComponent(InfoCardComponent),
            MockComponent(ResourceHandlingBannerComponent),
          ],
        },
      })
      .compileComponents();
    const fixture = TestBed.createComponent(DashboardLayoutComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('uses the Spartan sidebar for dashboard navigation', async () => {
    const fixture = await render(true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('hlm-sidebar stf-spartan-navbar')).not.toBeNull();
    expect(element.querySelector('hlm-sidebar')?.getAttribute('collapsible')).toBe('offcanvas');
    const layout = TestBed.inject(DashboardLayoutService);
    expect(layout.spartanSidebarVisible()).toBe(true);
    layout.toggleNav();
    fixture.detectChanges();
    expect(layout.spartanSidebarVisible()).toBe(false);
    layout.expandNav();
    fixture.detectChanges();
    expect(layout.spartanSidebarVisible()).toBe(true);
    fixture.destroy();
    expect(layout.spartanSidebarVisible()).toBe(false);
  });

  it('synchronizes the desktop layout with the Hlm sidebar state', async () => {
    const fixture = await render(true);
    const element = fixture.nativeElement as HTMLElement;
    const sidebar = TestBed.inject(HlmSidebarService);
    const layout = TestBed.inject(DashboardLayoutService);

    sidebar.setOpen(false);
    fixture.detectChanges();

    expect(element.querySelector('nav')?.classList.contains('collapsed')).toBe(true);
    expect(element.querySelector('.dashboard-content')?.classList.contains('full-width')).toBe(true);
    expect(layout.spartanSidebarVisible()).toBe(false);

    sidebar.setOpen(true);
    fixture.detectChanges();

    expect(element.querySelector('nav')?.classList.contains('collapsed')).toBe(false);
    expect(element.querySelector('.dashboard-content')?.classList.contains('full-width')).toBe(false);
    expect(layout.spartanSidebarVisible()).toBe(true);

    fixture.destroy();
  });

  describe('Dashboard user menu footer', () => {
    async function render(inDashboard: boolean, version: string) {
      await TestBed.configureTestingModule({
        imports: [UserMenuComponent],
        providers: [
          provideRouter([]),
          { provide: NavigationService, useValue: { inDashboard, contextBoxMode: of(false) } },
          { provide: SDKService, useValue: { currentAccount: of({ id: 'account', title: 'Account' }) } },
          { provide: BackendConfigurationService, useValue: { getVersion: () => version, noStripe: () => false } },
          {
            provide: FeaturesService,
            useValue: {
              isAccountManager: of(false),
              isKbAdmin: of(false),
              unstable: {
                billing: of(false),
                retrievalAgents: of(false),
                modelManagement: of(false),
                nuaGuardsManagement: of(false),
              },
              authorized: { nuaKeys: of(false) },
            },
          },
          { provide: AccountService, useValue: { isRagAccount$: of(false) } },
          { provide: AccountVerificationService, useValue: { hasPendingDelete: () => false } },
          { provide: BillingService, useValue: { isSubscribedToStripe: of(false) } },
          { provide: NotificationService, useValue: { unreadNotificationsCount: of(0) } },
          { provide: SisModalService, useValue: {} },
          MockProvider(SvgIconRegistryService),
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(UserMenuComponent);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the version without an icon in the dashboard menu footer', async () => {
      const element = await render(true, 'local-stage');
      const footer = element.querySelector('.user-menu-footer');
      expect(footer?.textContent).toContain('local-stage');
      expect(footer?.querySelector('img, ng-icon, pa-icon')).toBeNull();
    });

    it('does not add the footer outside the dashboard', async () => {
      const element = await render(false, 'local-stage');
      expect(element.querySelector('.user-menu-footer')).toBeNull();
    });

    it('does not add the footer when the version is unavailable', async () => {
      const element = await render(true, '');
      expect(element.querySelector('.user-menu-footer')).toBeNull();
    });
  });

  it('keeps the existing navigation for other apps', async () => {
    const fixture = await render(false);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('nav > app-navbar')).not.toBeNull();
    expect(element.querySelector('hlm-sidebar')).toBeNull();
    expect(TestBed.inject(DashboardLayoutService).spartanSidebarVisible()).toBe(false);
  });

  it('keeps navigation hidden in Context Box mode', async () => {
    const fixture = await render(true, true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('nav')).toBeNull();
    expect(TestBed.inject(DashboardLayoutService).spartanSidebarVisible()).toBe(false);
  });
});
