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
import { of } from 'rxjs';
import { vi } from 'vitest';
import { SpartanNavbarComponent } from './spartan-navbar.component';

describe('Spartan dashboard navigation', () => {
  async function render(inArag: boolean, admin: boolean, memory = false) {
    await TestBed.configureTestingModule({
      imports: [SpartanNavbarComponent],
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
            isKbAdminOrContrib: of(admin),
            isKbAdmin: of(admin),
            isAragAdmin: of(admin),
            isAccountManager: of(admin),
            authorized: { remiMetrics: of(false), promptLab: of(true) },
            unstable: {
              retrievalAgents: of(true),
              modelManagement: of(false),
              raoWidget: of(false),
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
    const fixture = TestBed.createComponent(SpartanNavbarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders KB links and opens the advanced section', async () => {
    const fixture = await render(false, true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[hlmSidebarFooter]')).toBeNull();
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

  it('displays the brand in the sidebar and navigates home', async () => {
    const fixture = await render(false, true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const logo = (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>('stf-brand-logo img');
    expect(logo?.getAttribute('src')).toBe('/logo.svg');
    expect(logo?.getAttribute('alt')).toBe('Data Platform');
    logo?.closest('button')?.click();
    expect(navigate).toHaveBeenCalledWith(['/home']);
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
});
