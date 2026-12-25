/**
 * Resolves root-relative public asset paths (e.g. "/assets/school-media/...")
 * against Vite's configured BASE_URL so images work both at domain root ("/")
 * and on GitHub Pages project subpaths ("/<repo-name>/").
 */
export function resolvePublicAssetUrl(url: string): string {
  if (!url) return url;
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (url.startsWith('/api/')) {
    return url;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = url.startsWith('/') ? url.slice(1) : url;
  return `${normalizedBase}${cleanPath}`;
}
