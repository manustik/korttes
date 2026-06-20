import { useEffect } from 'react';

const COLORS = { dark: '#111110', light: '#f6f6f1' } as const;

/**
 * Sets the document background and the browser status-bar color to match a
 * full-bleed screen, so the safe-area insets (notch / home indicator), the
 * status bar and overscroll never reveal the opposite-theme document
 * background. Restores the previous theme on unmount.
 */
export function useScreenTheme(theme: 'dark' | 'light') {
  useEffect(() => {
    const root = document.documentElement;
    const prevTheme = root.dataset.theme;
    root.dataset.theme = theme;

    const meta = document.querySelector('meta[name="theme-color"]');
    const prevColor = meta?.getAttribute('content') ?? null;
    meta?.setAttribute('content', COLORS[theme]);

    return () => {
      if (prevTheme) root.dataset.theme = prevTheme;
      else root.removeAttribute('data-theme');
      if (prevColor) meta?.setAttribute('content', prevColor);
    };
  }, [theme]);
}
