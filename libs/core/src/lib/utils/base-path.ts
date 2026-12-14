export function cutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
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
