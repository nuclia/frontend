import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UserService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import { SisToastService } from '@nuclia/sistema';
import { SvgIconRegistryService } from 'angular-svg-icon';
import { MockPipe, MockProvider } from 'ng-mocks';
import { of } from 'rxjs';
import { CompactNumberPipe } from '../../pipes/compact-number.pipe';
import { CostTokenUsagePageComponent } from './cost-token-usage-page.component';

describe('CostTokenUsagePageComponent', () => {
  let component: CostTokenUsagePageComponent;
  let fixture: ComponentFixture<CostTokenUsagePageComponent>;

  beforeEach(async () => {
    const mockKb = {
      activityMonitor: {
        queryActivityLogs: vi.fn().mockReturnValue(of([])),
      },
    };

    await TestBed.configureTestingModule({
      imports: [CostTokenUsagePageComponent, MockPipe(CompactNumberPipe)],
      providers: [
        MockProvider(SDKService, {
          currentKb: of(mockKb as any),
          currentAccount: of({ id: 'acc-1' } as any),
          nuclia: { db: { getUsage: vi.fn().mockReturnValue(of([])) } } as any,
        }),
        MockProvider(UserService),
        MockProvider(SisToastService),
        {
          provide: SvgIconRegistryService,
          useValue: {
            loadSvg: () => {
              /* empty */
            },
          },
        },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CostTokenUsagePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
