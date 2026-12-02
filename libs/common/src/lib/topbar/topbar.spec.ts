import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AccountEntryContextService, BrandService, NavigationService, SDKService, UserService } from '@flaps/core';
import { MockComponent } from 'ng-mocks';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { KbSwitchComponent } from './kb-switch/kb-switch.component';
import { PlanStatusComponent } from './plan-status/plan-status.component';
import { TopbarComponent } from './topbar.component';
import { UserMenuComponent } from './user-menu/user-menu.component';

describe('Dashboard topbar', () => {
  async function render(spartanSidebar: boolean, inAdminApp = false, origin = 'dashboard', contextBoxMode = false) {
    const navigateExternal = vi.fn();
    await TestBed.configureTestingModule({
      imports: [TopbarComponent],
      providers: [
        provideRouter([]),
        {
          provide: NavigationService,
          useValue: {
            inAdminApp,
            fromApp: (app: string) => app === origin,
            contextBoxMode: of(contextBoxMode),
            homeUrl: of('/home'),
            getAccountSelectUrl: () => '/select',
            navigateExternal,
          },
        },
        { provide: BrandService, useValue: { logoPath: of('/logo.svg'), brandName: of('Data Platform') } },
        { provide: AccountEntryContextService, useValue: { getReturnUrl: () => '/return' } },
        { provide: SDKService, useValue: { isKbLoaded: false } },
        { provide: UserService, useValue: { userInfo: of(null) } },
      ],
    })
      .overrideComponent(TopbarComponent, {
        remove: {
          imports: [KbSwitchComponent, PlanStatusComponent, UserMenuComponent],
        },
        add: {
          imports: [
            MockComponent(KbSwitchComponent),
            MockComponent(PlanStatusComponent),
            MockComponent(UserMenuComponent),
          ],
        },
      })
      .compileComponents();
    const fixture = TestBed.createComponent(TopbarComponent);
    fixture.componentRef.setInput('spartanSidebar', spartanSidebar);
    fixture.detectChanges();
    return { fixture, navigateExternal };
  }

  it('renders an accessible Spartan sidebar trigger for the dashboard shell', async () => {
    const { fixture } = await render(true);
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('[hlmSidebarTrigger]');

    expect(trigger?.getAttribute('aria-label')).toBeTruthy();
    expect(trigger?.type).toBe('button');
    expect(element.querySelector('.topbar')?.classList.contains('spartan-sidebar')).toBe(true);

    fixture.destroy();
  });

  it('does not render a Spartan trigger for other navigation shells', async () => {
    const { fixture } = await render(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('[hlmSidebarTrigger]')).toBeNull();
    fixture.destroy();
  });

  it.each(['dashboard', 'rao'])('keeps the %s topbar logo and home navigation', async (origin) => {
    const { fixture, navigateExternal } = await render(false, false, origin);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const element = fixture.nativeElement as HTMLElement;
    const logo = element.querySelector<HTMLImageElement>('stf-brand-logo img');

    expect(logo?.getAttribute('src')).toBe('/logo.svg');
    expect(logo?.getAttribute('alt')).toBe('Data Platform');
    expect(element.querySelector('app-kb-switch')).not.toBeNull();
    logo?.closest('button')?.click();
    expect(navigate).toHaveBeenCalledWith(['/home']);
    expect(navigateExternal).not.toHaveBeenCalled();
  });

  it('returns from admin to the originating app and preserves its context switcher', async () => {
    const { fixture, navigateExternal } = await render(false, true, 'rao');
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-kb-switch')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('stf-brand-logo button')?.click();
    expect(navigateExternal).toHaveBeenCalledWith('/return');
  });

  it('hides the context switcher for admin entered from platform', async () => {
    const { fixture } = await render(false, true, 'platform');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-kb-switch')).toBeNull();
  });

  it('retains the Context Box logo outside the sidebar', async () => {
    const { fixture } = await render(false, false, 'dashboard', true);
    const logo = (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>('stf-brand-logo img');
    expect(logo?.getAttribute('src')).toBe('assets/logos/logo-context-box.svg');
  });
});
