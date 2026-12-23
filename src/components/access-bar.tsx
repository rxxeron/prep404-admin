'use client';

import { useEffect, useState } from 'react';

type Lang = 'bn' | 'en';
const TEXT_SCALES = [1, 1.125, 1.25] as const;

/**
 * Floating accessibility bar (Figma W4/W5): language, text size, dark mode, low-data.
 * Preferences persist in localStorage and apply to <html> so every screen picks them up.
 */
function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: keep the in-memory preference for this session.
  }
}

export function AccessBar({ theme, onToggleTheme }: { theme: 'light' | 'dark'; onToggleTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [scaleIndex, setScaleIndex] = useState(0);
  const [lowData, setLowData] = useState(false);

  // Preferences are best-effort: a full or blocked store must never break the workspace.
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const savedLang = readPref('prep404.admin.lang');
    if (savedLang === 'bn' || savedLang === 'en') setLang(savedLang);
    const savedScale = Number(readPref('prep404.admin.textScale'));
    if (savedScale >= 0 && savedScale < TEXT_SCALES.length) setScaleIndex(savedScale);
    setLowData(readPref('prep404.admin.lowData') === '1');
    setHydrated(true);
  }, []);

  useEffect(() => {
    // Keep document lang 'en' until dashboard chrome is translated so assistive tech reads English labels properly.
    document.documentElement.lang = 'en';
    if (hydrated) writePref('prep404.admin.lang', lang);
  }, [lang, hydrated]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${TEXT_SCALES[scaleIndex] * 100}%`;
    if (hydrated) writePref('prep404.admin.textScale', String(scaleIndex));
  }, [scaleIndex, hydrated]);

  useEffect(() => {
    document.documentElement.classList.toggle('low-data', lowData);
    if (hydrated) writePref('prep404.admin.lowData', lowData ? '1' : '0');
  }, [lowData, hydrated]);

  const button = 'flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD166]';

  if (!open) {
    return (
      <div className="access-bar fixed bottom-[min(calc(5rem+env(safe-area-inset-bottom)),calc(100dvh-4rem))] right-4 lg:bottom-4 z-40">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label="Open accessibility options"
          title="Accessibility options"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2A1225]/90 text-xs font-bold text-white shadow-lg shadow-[#2A1225]/30 ring-1 ring-white/15 backdrop-blur hover:bg-[#2A1225] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          Aa
        </button>
      </div>
    );
  }

  return (
    <div role="toolbar" aria-label="Accessibility" className="access-bar fixed bottom-[min(calc(5rem+env(safe-area-inset-bottom)),calc(100dvh-4rem))] right-4 lg:bottom-4 z-40 flex items-center gap-1 rounded-full bg-[#2A1225] p-1.5 text-white shadow-2xl shadow-[#2A1225]/40 ring-1 ring-white/10">
      <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
        className={`${button} bg-[#FF7A36] px-4 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
        {lang === 'bn' ? 'EN' : 'বাংলা'}
      </button>
      <button type="button" onClick={() => setScaleIndex((scaleIndex + 1) % TEXT_SCALES.length)} aria-label={`Text size ${Math.round(TEXT_SCALES[scaleIndex] * 100)}%, change`}
        className={`${button} hover:bg-white/10 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
        Aa{scaleIndex > 0 ? '+'.repeat(scaleIndex) : '+'}
      </button>
      <button type="button" onClick={onToggleTheme} aria-pressed={theme === 'dark'} aria-label="Dark mode"
        className={`${button} hover:bg-white/10 ${theme === 'dark' ? 'bg-white/15' : ''} min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
        <span aria-hidden="true">◐</span>
      </button>
      <button type="button" onClick={() => setLowData(!lowData)} aria-pressed={lowData} aria-label="Low-data mode"
        className={`${button} hover:bg-white/10 ${lowData ? 'bg-[#FFD166] text-[#2A1225]' : ''} min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
        2G
      </button>
      <button type="button" onClick={() => setOpen(false)} aria-label="Collapse accessibility options"
        className={`${button} hover:bg-white/15 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
        ×
      </button>
    </div>
  );
}
