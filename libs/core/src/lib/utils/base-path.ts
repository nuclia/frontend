export function cutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export const PLATFORM_APP_BASE_PATHS: Readonly<Record<string, string>> = { rag: '/rag', admin: '/admin' };

export function getKnownBasePath(pathname: string): string {
  const path = cutTrailingSlash(pathname);
  return (
    Object.values(PLATFORM_APP_BASE_PATHS).find((basePath) => path === basePath || path.startsWith(`${basePath}/`)) ||
    ''
  );
}

export function getAppBaseUrl(baseUri: string = document.baseURI): string {
  const { origin, pathname } = new URL(baseUri);
  return `${origin}${cutTrailingSlash(pathname)}`;
}

export function getPathWithoutBase(url: string, baseUri: string = document.baseURI): string {
  const basePath = cutTrailingSlash(new URL(baseUri).pathname);
  const { pathname } = new URL(url, baseUri);
  if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) {
    return pathname.slice(basePath.length) || '/';
  }
  return pathname;
}
