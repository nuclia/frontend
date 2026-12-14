import { Component, inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SDKService } from '@flaps/core';

// This component is just starting the oauth flow.
// It avoids injecting the sdkservice in the route guard, as the config might not be loaded
// at the time the guard is executed
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '',
})
export class AppLoginComponent implements OnInit {
  sdk = inject(SDKService);
  route = inject(ActivatedRoute);

  ngOnInit() {
    this.route.queryParams.subscribe((params) => {
      const isSamlIdpLogin = !!params['saml_ref'] && !!params['nonce'];
      const isAwsMarketplaceLogin = !!params['aws_marketplace_ref'] && !!params['aws_marketplace_nonce'];
      this.sdk.nuclia.auth.redirectToOAuth(
        { ...params },
        isSamlIdpLogin || isAwsMarketplaceLogin ? { prompt: 'login' } : undefined,
      );
    });
  }
}
