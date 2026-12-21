import { getSafeRedirectBaseUrl, getSafeRedirectOrigin } from './safe-redirect';

describe('getSafeRedirectOrigin', () => {
  const apiOrigin = 'https://accounts.stashify.cloud';

  it('returns the origin when the url is a subdomain of the same main domain', () => {
    expect(getSafeRedirectOrigin('https://platform.stashify.cloud/admin/at/my-account', apiOrigin)).toBe(
      'https://platform.stashify.cloud',
    );
  });

  it('returns the origin for a multi-label main domain, matching same-suffix subdomains', () => {
    expect(
      getSafeRedirectOrigin(
        'https://platform.gcp-global-dev-1.nuclia.io/admin/at/my-account',
        'https://accounts.gcp-global-dev-1.nuclia.io',
      ),
    ).toBe('https://platform.gcp-global-dev-1.nuclia.io');
  });

  it('rejects a different main domain', () => {
    expect(getSafeRedirectOrigin('https://platform.evil.com/admin/at/my-account', apiOrigin)).toBeNull();
  });

  it('rejects a lookalike domain that only shares a suffix substring', () => {
    expect(getSafeRedirectOrigin('https://notstashify.cloud/at/my-account', apiOrigin)).toBeNull();
  });

  it('rejects a domain-confusion attempt appending the real domain as a subdomain of an attacker domain', () => {
    expect(getSafeRedirectOrigin('https://stashify.cloud.evil.com/at/my-account', apiOrigin)).toBeNull();
  });

  it('rejects http (non-localhost)', () => {
    expect(getSafeRedirectOrigin('http://platform.stashify.cloud/admin/at/my-account', apiOrigin)).toBeNull();
  });

  it('allows http://localhost for local dev, regardless of apiOrigin', () => {
    expect(getSafeRedirectOrigin('http://localhost:4300/at/my-account', apiOrigin)).toBe('http://localhost:4300');
  });

  it('rejects a bare main domain with no subdomain', () => {
    expect(getSafeRedirectOrigin('https://stashify.cloud/at/my-account', apiOrigin)).toBeNull();
  });

  it('returns null for a malformed url', () => {
    expect(getSafeRedirectOrigin('not-a-url', apiOrigin)).toBeNull();
  });

  it('returns null for an empty string', () => {
    expect(getSafeRedirectOrigin('', apiOrigin)).toBeNull();
  });
});

describe('getSafeRedirectBaseUrl', () => {
  const apiOrigin = 'https://accounts.stashify.cloud';

  it('keeps the app base path without trailing slash', () => {
    expect(getSafeRedirectBaseUrl('https://platform.stashify.cloud/rag/', apiOrigin)).toBe(
      'https://platform.stashify.cloud/rag',
    );
  });

  it('returns the bare origin when the url has no base path', () => {
    expect(getSafeRedirectBaseUrl('https://rao.stashify.cloud', apiOrigin)).toBe('https://rao.stashify.cloud');
  });

  it('drops a path that is not a known app base path', () => {
    expect(getSafeRedirectBaseUrl('https://platform.stashify.cloud/some/section', apiOrigin)).toBe(
      'https://platform.stashify.cloud',
    );
    expect(getSafeRedirectBaseUrl('https://platform.stashify.cloud/ragged', apiOrigin)).toBe(
      'https://platform.stashify.cloud',
    );
  });

  it('rejects a different main domain', () => {
    expect(getSafeRedirectBaseUrl('https://platform.evil.com/rag', apiOrigin)).toBeNull();
  });
});
