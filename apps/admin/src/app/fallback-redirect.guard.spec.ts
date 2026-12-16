import { TestBed } from '@angular/core/testing';
import { BackendConfigurationService, OAuthService } from '@flaps/core';
import { fallbackRedirectGuard } from './fallback-redirect.guard';

describe('fallbackRedirectGuard', () => {
  const originalLocation = window.location;
  let location: { href: string; search: string };

  beforeEach(() => {
    location = { href: 'https://platform.nuclia.cloud/unknown/page?foo=bar', search: '?foo=bar' };
    Object.defineProperty(window, 'location', { configurable: true, value: location });
    TestBed.configureTestingModule({
      providers: [
        { provide: OAuthService, useValue: { getCameFrom: () => 'https://rag.nuclia.cloud' } },
        { provide: BackendConfigurationService, useValue: { getAPIOrigin: () => 'https://europe-1.nuclia.cloud/api' } },
      ],
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    document.head.querySelector('base')?.remove();
  });

  function setBase(href: string) {
    const base = document.createElement('base');
    base.setAttribute('href', href);
    document.head.appendChild(base);
  }

  function run() {
    return TestBed.runInInjectionContext(() => fallbackRedirectGuard());
  }

  it('should keep the path untouched with the root base', () => {
    setBase('/');
    expect(run()).toBe(false);
    expect(location.href).toBe('https://rag.nuclia.cloud/unknown/page?foo=bar');
  });

  it('should not carry the base path over to the originating app', () => {
    setBase('/admin/');
    location.href = 'https://platform.nuclia.cloud/admin/unknown/page?foo=bar';
    expect(run()).toBe(false);
    expect(location.href).toBe('https://rag.nuclia.cloud/unknown/page?foo=bar');
  });

  it('should keep the base path of an originating app served under the platform host', () => {
    setBase('/admin/');
    TestBed.overrideProvider(OAuthService, { useValue: { getCameFrom: () => 'https://platform.nuclia.cloud/rag' } });
    location.href = 'https://platform.nuclia.cloud/admin/unknown/page?foo=bar';
    expect(run()).toBe(false);
    expect(location.href).toBe('https://platform.nuclia.cloud/rag/unknown/page?foo=bar');
  });

  it('should show the 404 page when the origin is not trusted', () => {
    setBase('/admin/');
    TestBed.overrideProvider(OAuthService, { useValue: { getCameFrom: () => 'https://rag.evil.com' } });
    expect(run()).toBe(true);
  });
});
