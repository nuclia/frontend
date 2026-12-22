import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BackendConfigurationService } from '@progress/pdp-app-core';
import { MockProvider } from 'ng-mocks';
import { UserContainerComponent } from './user-container.component';

describe('UserContainerComponent', () => {
  let component: UserContainerComponent;
  let fixture: ComponentFixture<UserContainerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [MockProvider(BackendConfigurationService)],
    }).compileComponents();

    fixture = TestBed.createComponent(UserContainerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
