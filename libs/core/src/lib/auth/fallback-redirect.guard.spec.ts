import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BackendConfigurationService } from '../config';
import { fallbackRedirectGuard } from './fallback-redirect.guard';
import { OAuthService } from './oauth.service';

describe('fallbackRedirectGuard', () => {
  let doc: { baseURI: string; location: { href: string; search: string } };
  let cameFrom: string;

  beforeEach(() => {
    cameFrom = 'https://rag.nuclia.cloud';
    doc = {
      baseURI: 'https://auth.nuclia.cloud/',
      location: { href: 'https://auth.nuclia.cloud/user/onboarding?foo=bar', search: '?foo=bar' },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: doc },
        { provide: OAuthService, useValue: { getCameFrom: () => cameFrom } },
        { provide: BackendConfigurationService, useValue: { getAPIOrigin: () => 'https://europe-1.nuclia.cloud/api' } },
      ],
    });
  });

  function run() {
    return TestBed.runInInjectionContext(() => fallbackRedirectGuard());
  }

  it('should redirect to the originating app keeping path and query', () => {
    expect(run()).toBe(false);
    expect(doc.location.href).toBe('https://rag.nuclia.cloud/user/onboarding?foo=bar');
  });

  it('should not carry the base path of the current app over to the originating app', () => {
    doc.baseURI = 'https://platform.nuclia.cloud/admin/';
    doc.location.href = 'https://platform.nuclia.cloud/admin/unknown/page?foo=bar';
    expect(run()).toBe(false);
    expect(doc.location.href).toBe('https://rag.nuclia.cloud/unknown/page?foo=bar');
  });

  it('should keep the base path of an originating app served under the platform host', () => {
    cameFrom = 'https://platform.nuclia.cloud/rag';
    expect(run()).toBe(false);
    expect(doc.location.href).toBe('https://platform.nuclia.cloud/rag/user/onboarding?foo=bar');
  });

  it('should allow the 404 page when the origin belongs to another domain', () => {
    cameFrom = 'https://rag.evil.com';
    expect(run()).toBe(true);
    expect(doc.location.href).toBe('https://auth.nuclia.cloud/user/onboarding?foo=bar');
  });

  it('should allow the 404 page for non-https origins other than localhost', () => {
    cameFrom = 'http://rag.nuclia.cloud';
    expect(run()).toBe(true);
  });

  it('should allow the 404 page when cameFrom is not a valid URL', () => {
    cameFrom = 'not a url';
    expect(run()).toBe(true);
  });
});
