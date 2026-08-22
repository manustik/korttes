import { useEffect } from 'react';

const ORIGIN = (import.meta.env.VITE_APP_URL ?? 'https://korttes.com').replace(/\/$/, '');
const DEFAULT_IMAGE = `${ORIGIN}/og.png`;
const DEFAULT_DESCRIPTION =
  'Agenda, reservas online, clientes y equipo en una sola app para peluquerías y barberías.';

interface SeoMetaProps {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
}

function setMeta(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

/** Keeps titles, canonical URLs and social metadata accurate in the client-rendered SPA. */
export function SeoMeta({ title, description, path, noIndex = false }: SeoMetaProps) {
  useEffect(() => {
    const canonicalUrl = `${ORIGIN}${path === '/' ? '' : path}`;
    document.title = title;
    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      noIndex ? 'noindex, nofollow' : 'index, follow',
    );
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', DEFAULT_IMAGE);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_IMAGE);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    return () => {
      document.title = 'Korttes';
      setMeta('meta[name="description"]', 'name', 'description', DEFAULT_DESCRIPTION);
      setMeta('meta[name="robots"]', 'name', 'robots', 'noindex, nofollow');
      document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.remove();
    };
  }, [description, noIndex, path, title]);

  return null;
}
