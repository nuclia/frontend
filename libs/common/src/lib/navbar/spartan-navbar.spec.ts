import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  AccountEntryContextService,
  BackendConfigurationService,
  BrandService,
  FeatureFlagService,
  FeaturesService,
  NavigationService,
  SDKService,
} from '@flaps/core';
import { SisModalService } from '@nuclia/sistema';
import { HlmSidebarService } from '@progress/pdp-ui-spartan/sidebar';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { SpartanNavbarComponent } from './spartan-navbar.component';

@Component({
  imports: [SpartanNavbarComponent],
  template: `
    <stf-spartan-navbar class="flex min-h-0 flex-1 flex-col">
      <button sidebar-header>Environment</button>
      <button sidebar-footer>Environment</button>
      <button sidebar-footer>User</button>
    </stf-spartan-navbar>
  `,
})
class SidebarFooterHostComponent {}

describe('Spartan dashboard navigation', () => {
  async function render(
    inArag: boolean,
    admin: boolean,
    memory = false,
    withFooter = false,
    options: { contributor?: boolean; remi?: boolean; widget?: boolean } = {},
  ) {
    await TestBed.configureTestingModule({
      imports: [SpartanNavbarComponent, SidebarFooterHostComponent],
      providers: [
        provideRouter([]),
        {
          provide: NavigationService,
          useValue: {
            inArag: () => of(inArag),
            inDashboard: true,
            inAdminApp: false,
            inRaoApp: false,
            contextBoxMode: of(false),
            homeUrl: of('/home'),
            getAccountSelectUrl: () => '/select',
            getKbUrl: () => '/kb',
            getRetrievalAgentUrl: () => '/arag',
            getAccountManageUrl: () => '/account',
            getPlatformUrl: () => '/platform',
            inKbSettings: () => false,
            inAragSettings: () => false,
          },
        },
        {
          provide: SDKService,
          useValue: {
            currentAccount: of({ slug: 'account' }),
            currentKb: of({ slug: 'kb', id: 'kb' }),
            currentArag: of({ slug: 'arag' }),
            isAragWithMemory: of(memory),
          },
        },
        {
          provide: FeaturesService,
          useValue: {
            isKbAdminOrContrib: of(options.contributor ?? admin),
            isKbAdmin: of(admin),
            isAragAdmin: of(admin),
            isAccountManager: of(admin),
            authorized: { remiMetrics: of(options.remi ?? false), promptLab: of(true) },
            unstable: {
              retrievalAgents: of(true),
              modelManagement: of(false),
              raoWidget: of(options.widget ?? false),
              agenticSearch: of(false),
            },
          },
        },
        { provide: FeatureFlagService, useValue: { isStageOrDev: true } },
        { provide: BrandService, useValue: { logoPath: of('/logo.svg'), brandName: of('Data Platform') } },
        { provide: AccountEntryContextService, useValue: {} },
        { provide: BackendConfigurationService, useValue: { noStripe: () => false, getVersion: () => 'local-stage' } },
        { provide: SisModalService, useValue: {} },
      ],
    }).compileComponents();
    const fixture = withFooter
      ? TestBed.createComponent(SidebarFooterHostComponent)
      : TestBed.createComponent(SpartanNavbarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders KB links and opens the advanced section', async () => {
    const fixture = await render(false, true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[hlmSidebarFooter]')?.textContent?.trim()).toBe('');
    expect(element.querySelector('[data-cy="go-to-home"]')?.getAttribute('href')).toBe('/kb');
    expect(element.querySelector('[data-cy="go-to-data"]')?.getAttribute('href')).toBe('/kb/data');
    const advanced = element.querySelector<HTMLButtonElement>('[data-cy="go-to-advanced"]');
    expect(advanced?.getAttribute('aria-expanded')).toBe('false');
    advanced?.click();
    fixture.detectChanges();
    expect(advanced?.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-cy="go-to-settings"]')?.getAttribute('href')).toBe('/kb/manage');
    const metrics = element.querySelector<HTMLButtonElement>('[data-cy="go-to-metrics-section"]');
    expect(metrics?.getAttribute('aria-expanded')).toBe('false');
    metrics?.click();
    fixture.detectChanges();
    expect(metrics?.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-cy="go-to-cost-token"]')?.getAttribute('href')).toBe(
      '/kb/metrics/tokens-and-time-usage',
    );
  });

  it('places projected controls in the footer outside the scrollable navigation', async () => {
    const fixture = await render(false, true, false, true);
    const element = fixture.nativeElement as HTMLElement;
    const footer = element.querySelector('[hlmSidebarFooter]');
    expect(footer?.querySelectorAll('button').length).toBe(2);
    expect(element.querySelector('[hlmSidebarContent] [sidebar-footer]')).toBeNull();
    element.querySelector<HTMLButtonElement>('[data-cy="go-to-advanced"]')?.click();
    fixture.detectChanges();
    expect(footer?.querySelectorAll('button').length).toBe(2);
  });

  it('places projected controls below the logo in the header', async () => {
    const fixture = await render(false, true, false, true);
    const element = fixture.nativeElement as HTMLElement;
    const header = element.querySelector('[hlmSidebarHeader]');
    const logo = header?.querySelector('stf-brand-logo');
    const control = header?.querySelector('[sidebar-header]');
    expect(logo).not.toBeNull();
    expect(control?.textContent).toContain('Environment');
    expect(logo && control && logo.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(element.querySelector('[hlmSidebarContent] [sidebar-header]')).toBeNull();
  });

  it('displays the brand in the sidebar and navigates home', async () => {
    const fixture = await render(false, true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const logo = (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>('stf-brand-logo img');
    expect(logo?.getAttribute('src')).toBe('/logo.svg');
    expect(logo?.getAttribute('alt')).toBe('Data Platform');
    logo?.closest('button')?.click();
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });

  it('closes the mobile sidebar after selecting an authorized navigation link', async () => {
    const fixture = await render(false, true);
    const closeMobileSidebar = vi.spyOn(TestBed.inject(HlmSidebarService), 'setOpenMobile');
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const homeLink = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('[data-cy="go-to-home"]');

    homeLink?.click();

    expect(closeMobileSidebar).toHaveBeenCalledWith(false);
  });

  it('inherits the sidebar colour for navigation icons', async () => {
    const fixture = await render(false, true);
    const icons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[hlmSidebarMenu] ng-icon');
    expect(icons.length).toBeGreaterThan(0);
    icons.forEach((icon) => expect(icon.style.getPropertyValue('--ng-icon__color')).toBe(''));
  });

  it('preserves agent permissions and memory feature visibility', async () => {
    const fixture = await render(true, false, true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-cy="go-to-agent-workflow"]')?.getAttribute('aria-disabled')).toBe('true');
    expect(element.querySelector('[data-cy="go-to-sessions"]')?.getAttribute('href')).toBe('/arag/sessions');
    expect(element.querySelector('[data-cy="go-to-widget"]')).toBeNull();
    expect(element.querySelector<HTMLButtonElement>('[data-cy="go-to-advanced"]')?.disabled).toBe(true);
  });

  it('preserves contributor access and admin-only KB links', async () => {
    const fixture = await render(false, false, false, false, { contributor: true, remi: true });
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[data-cy="go-to-advanced"]')?.click();
    element.querySelector<HTMLButtonElement>('[data-cy="go-to-metrics-section"]')?.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-cy="go-to-settings"]')?.getAttribute('aria-disabled')).toBe('true');
    expect(element.querySelector('[data-cy="go-to-settings"]')?.getAttribute('href')).toBeNull();
    expect(element.querySelector('[data-cy="go-to-tasks"]')?.getAttribute('href')).toBe('/kb/tasks');
    expect(element.querySelector('[data-cy="go-to-api-keys"]')).toBeNull();
    expect(element.querySelector('[data-cy="go-to-users"]')).toBeNull();
    expect(element.querySelector('[data-cy="go-to-remi-analytics"]')?.getAttribute('href')).toBe(
      '/kb/metrics/remi-analytics',
    );
  });

  it('shows enabled agent features and keeps KB metrics out of agent navigation', async () => {
    const fixture = await render(true, true, true, false, { widget: true });
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[data-cy="go-to-advanced"]')?.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-cy="go-to-widget"]')?.getAttribute('href')).toBe('/arag/widgets');
    expect(element.querySelector('[data-cy="go-to-search"]')?.getAttribute('href')).toBe('/arag/search');
    expect(element.querySelector('[data-cy="go-to-activity-log"]')?.getAttribute('href')).toBe('/arag/activity');
    expect(element.querySelector('[data-cy="go-to-metrics-section"]')).toBeNull();
  });
});
