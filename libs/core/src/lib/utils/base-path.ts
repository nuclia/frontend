export function getAppBaseUrl(baseUri: string = document.baseURI): string {
  const { origin, pathname } = new URL(baseUri);
  return `${origin}${pathname.replace(/\/+$/, '')}`;
}

export function getPathWithoutBase(url: string, baseUri: string = document.baseURI): string {
  const basePath = new URL(baseUri).pathname.replace(/\/+$/, '');
  const { pathname } = new URL(url, baseUri);
  if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) {
    return pathname.slice(basePath.length) || '/';
  }
  return pathname;
}
