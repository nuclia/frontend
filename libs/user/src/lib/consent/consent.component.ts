import { ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { BackendConfigurationService, OAuthConsentData, OAuthService } from '@flaps/core';
import { PaAvatarModule, PaButtonModule, PaIconModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';

const INVISIBLE_SCOPES = ['offline'];

@Component({
  selector: 'stf-consent',
  templateUrl: './consent.component.html',
  styleUrls: ['./consent.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [PaAvatarModule, PaIconModule, FormsModule, PaButtonModule, TranslatePipe],
})
export class ConsentComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private oAuthService = inject(OAuthService);
  private backendConfig = inject(BackendConfigurationService);

  consentChallenge: string | null = null;
  consentData: OAuthConsentData | undefined;
  error: string | null = null;

  logoPath = this.backendConfig.getLogoPath();
  brandName = this.backendConfig.getBrandName();

  @ViewChild('form') form: ElementRef | undefined;
  @ViewChild('rejectForm') rejectForm: ElementRef | undefined;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.has('error')) {
      this.error = 'login.error.' + params.get('error');
      return;
    }
    this.consentChallenge = params.get('consent_challenge');

    // Get data from resolver - resolver handles skip_consent auto-submit before component loads
    this.consentData = this.route.snapshot.data['consentData'];

    if (!this.consentData && !this.consentChallenge) {
      this.error = 'login.error.unknown_consent_challenge';
    }
  }

  oAuthConsentUrl() {
    return this.oAuthService.consentUrl();
  }

  visibleScopes(): string[] {
    return (this.consentData?.requested_scope || []).filter((scope: string) => !INVISIBLE_SCOPES.includes(scope));
  }

  acceptedScopes(): string {
    return JSON.stringify(this.consentData?.requested_scope || []);
  }

  scopeKey(scope: string): string {
    return scope.replaceAll(':', '.');
  }

  acceptConsent() {
    this.form?.nativeElement.submit();
  }

  rejectConsent() {
    this.rejectForm?.nativeElement.submit();
  }
}
