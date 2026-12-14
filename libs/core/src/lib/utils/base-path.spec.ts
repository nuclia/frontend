import { cutTrailingSlash, getAppBaseUrl, getPathWithoutBase } from './base-path';

describe('cutTrailingSlash', () => {
  it('removes every trailing slash and nothing else', () => {
    expect(cutTrailingSlash('https://platform.stashify.cloud/admin/')).toBe('https://platform.stashify.cloud/admin');
    expect(cutTrailingSlash('https://platform.stashify.cloud/admin///')).toBe('https://platform.stashify.cloud/admin');
    expect(cutTrailingSlash('https://platform.stashify.cloud/admin')).toBe('https://platform.stashify.cloud/admin');
  });
});

describe('getAppBaseUrl', () => {
  it('returns the bare origin with the root base', () => {
    expect(getAppBaseUrl('https://rag.stashify.cloud/')).toBe('https://rag.stashify.cloud');
  });

  it('returns the origin plus the base path without trailing slash', () => {
    expect(getAppBaseUrl('https://platform.stashify.cloud/admin/')).toBe('https://platform.stashify.cloud/admin');
  });
});

describe('getPathWithoutBase', () => {
  it('strips the base path', () => {
    expect(
      getPathWithoutBase(
        'https://platform.stashify.cloud/admin/at/my-account',
        'https://platform.stashify.cloud/admin/',
      ),
    ).toBe('/at/my-account');
  });

  it('returns the root when the url is the base path itself', () => {
    expect(getPathWithoutBase('https://platform.stashify.cloud/admin', 'https://platform.stashify.cloud/admin/')).toBe(
      '/',
    );
    expect(getPathWithoutBase('https://platform.stashify.cloud/admin/', 'https://platform.stashify.cloud/admin/')).toBe(
      '/',
    );
  });

  it('keeps the path untouched with the root base', () => {
    expect(getPathWithoutBase('https://rag.stashify.cloud/at/my-account', 'https://rag.stashify.cloud/')).toBe(
      '/at/my-account',
    );
  });

  it('does not strip a path that only shares the base prefix', () => {
    expect(
      getPathWithoutBase('https://platform.stashify.cloud/administrator', 'https://platform.stashify.cloud/admin/'),
    ).toBe('/administrator');
  });
});
