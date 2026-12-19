'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface MobileNavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number | null;
}

export interface MobileNavGroup {
  id: string;
  label: string;
  items: MobileNavItem[];
}

/**
 * Shared <1024px bottom bar (4 primary items + More drawer) matching Figma Console mobile frames.
 * Every touch target is >= 48px high with visible keyboard focus styling.
 */
export function ConsoleMobileNav({
  activeId,
  primaryItems,
  groups,
}: {
  activeId: string;
  primaryItems: MobileNavItem[];
  groups: MobileNavGroup[];
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const primaryIds = new Set(primaryItems.map((i) => i.id));
  const moreIsActive = !primaryIds.has(activeId);

  return (
    <>
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All navigation sections"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="max-h-[78vh] overflow-y-auto rounded-t-3xl border-t border-white/[0.1] bg-[#2E1426] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#E5DCE2]">All sections</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Close
              </button>
            </div>
            <div className="space-y-4">
              {groups.map((g) => (
                <div key={g.id} className="space-y-1.5">
                  <div className="px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#C4B5C0]">
                    {g.label}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {g.items.map((item) => {
                      const active = item.id === activeId;
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={() => setMoreOpen(false)}
                          className={`flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                            active
                              ? 'bg-[#FF7A36] text-white'
                              : 'bg-white/[0.06] text-[#F5EEF3] hover:bg-white/[0.12]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0">{item.icon}</span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge != null && item.badge > 0 && (
                            <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2DED8] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/[0.08] dark:bg-[#111827]/95 lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 py-1.5">
          {primaryItems.slice(0, 4).map((item) => {
            const active = item.id === activeId;
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  active
                    ? 'text-[#542747] dark:text-[#FDBA74]'
                    : 'text-[#5C5650] dark:text-slate-300'
                }`}
              >
                <span
                  className={`relative flex h-7 w-11 items-center justify-center rounded-full ${
                    active ? 'bg-[#FFF4ED] text-[#C2410C] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]' : ''
                  }`}
                >
                  {item.icon}
                  {item.badge != null && item.badge > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 rounded-full bg-[#FF7A36] px-1 text-[9px] font-bold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              moreOpen || moreIsActive
                ? 'text-[#542747] dark:text-[#FDBA74]'
                : 'text-[#5C5650] dark:text-slate-300'
            }`}
          >
            <span
              className={`flex h-7 w-11 items-center justify-center rounded-full text-base leading-none ${
                moreOpen || moreIsActive ? 'bg-[#FFF4ED] text-[#C2410C] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]' : ''
              }`}
            >
              •••
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
