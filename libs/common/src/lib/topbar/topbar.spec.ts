import { TestBed } from '@angular/core/testing';
import { NavigationService, UserService } from '@flaps/core';
import { MockComponent } from 'ng-mocks';
import { of } from 'rxjs';
import { BrandLogoComponent } from './brand-logo.component';
import { KbSwitchComponent } from './kb-switch/kb-switch.component';
import { PlanStatusComponent } from './plan-status/plan-status.component';
import { TopbarComponent } from './topbar.component';
import { UserMenuComponent } from './user-menu/user-menu.component';

describe('Dashboard topbar', () => {
  async function render(spartanSidebar: boolean) {
    await TestBed.configureTestingModule({
      imports: [TopbarComponent],
      providers: [
        { provide: NavigationService, useValue: { inAdminApp: false, fromApp: () => false } },
        { provide: UserService, useValue: { userInfo: of(null) } },
      ],
    })
      .overrideComponent(TopbarComponent, {
        remove: {
          imports: [KbSwitchComponent, PlanStatusComponent, UserMenuComponent, BrandLogoComponent],
        },
        add: {
          imports: [
            MockComponent(KbSwitchComponent),
            MockComponent(PlanStatusComponent),
            MockComponent(UserMenuComponent),
            MockComponent(BrandLogoComponent),
          ],
        },
      })
      .compileComponents();
    const fixture = TestBed.createComponent(TopbarComponent);
    fixture.componentRef.setInput('spartanSidebar', spartanSidebar);
    fixture.detectChanges();
    return fixture;
  }

  it('renders an accessible Spartan sidebar trigger for the dashboard shell', async () => {
    const fixture = await render(true);
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('[hlmSidebarTrigger]');

    expect(trigger?.getAttribute('aria-label')).toBeTruthy();
    expect(trigger?.type).toBe('button');
    expect(element.querySelector('.topbar')?.classList.contains('spartan-sidebar')).toBe(true);

    fixture.destroy();
  });

  it('does not render a Spartan trigger for other navigation shells', async () => {
    const fixture = await render(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('[hlmSidebarTrigger]')).toBeNull();
    fixture.destroy();
  });
});
