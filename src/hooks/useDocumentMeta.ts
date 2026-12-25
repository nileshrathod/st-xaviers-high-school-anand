import { useEffect } from 'react';
import { Language } from '../types/content';

interface DocumentMetaOptions {
  title: string;
  description: string;
  language: Language;
  jsonLd?: Record<string, unknown> | null;
}

export function useDocumentMeta({ title, description, language, jsonLd }: DocumentMetaOptions) {
  useEffect(() => {
    const suffix =
      language === 'gu'
        ? 'સેન્ટ ઝેવિયર્સ હાઈસ્કૂલ, ગામડી-આણંદ'
        : "St. Xavier's High School, Gamdi-Anand";
    const fullTitle = title.includes(suffix) ? title : `${title} — ${suffix}`;
    document.title = fullTitle;

    const updateMeta = (selector: string, attr: string, value: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        if (selector.includes('property=')) {
          const prop = selector.match(/property="([^"]+)"/)?.[1];
          if (prop) el.setAttribute('property', prop);
        } else {
          const name = selector.match(/name="([^"]+)"/)?.[1];
          if (name) el.setAttribute('name', name);
        }
        document.head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };

    updateMeta('meta[name="description"]', 'content', description);
    updateMeta('meta[property="og:title"]', 'content', fullTitle);
    updateMeta('meta[property="og:description"]', 'content', description);
    updateMeta('meta[name="twitter:title"]', 'content', fullTitle);
    updateMeta('meta[name="twitter:description"]', 'content', description);

    // Canonical URL
    const canonicalHref = `${window.location.origin}${window.location.pathname}`;
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalHref;

    // Bilingual hreflang annotations with absolute URLs
    const hreflangs: Array<[string, string]> = [
      ['en', `${canonicalHref}?lang=en`],
      ['gu', `${canonicalHref}?lang=gu`],
      ['x-default', canonicalHref],
    ];
    for (const [code, href] of hreflangs) {
      let linkEl = document.querySelector(
        `link[rel="alternate"][hreflang="${code}"]`,
      ) as HTMLLinkElement | null;
      if (!linkEl) {
        linkEl = document.createElement('link');
        linkEl.rel = 'alternate';
        linkEl.hreflang = code;
        document.head.appendChild(linkEl);
      }
      linkEl.href = href;
    }

    // Optional route-specific JSON-LD
    const existingScript = document.getElementById('sxhs-route-jsonld');
    if (jsonLd) {
      const script = existingScript || document.createElement('script');
      script.id = 'sxhs-route-jsonld';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(jsonLd);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [title, description, language, jsonLd]);
}
