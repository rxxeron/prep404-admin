'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { adminPathForTab, type AdminTab } from '../lib/role-access';
import type { StaffUser } from '../types/admin';

export interface AdminNavItem {
  id: AdminTab;
  label: string;
  caption: string;
  icon: string;
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminTab[];
}

interface AdminSidebarProps {
  activeTab: AdminTab;
  navGroups: AdminNavGroup[];
  visibleNavItems: AdminNavItem[];
  opsData: any;
  staffUser: StaffUser;
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  renderIcon: (name: string, className?: string) => React.ReactNode;
}

export function AdminSidebar({
  activeTab,
  navGroups,
  visibleNavItems,
  opsData,
  staffUser,
  isSidebarCollapsed,
  toggleSidebar,
  renderIcon,
}: AdminSidebarProps) {
  const [navSearch, setNavSearch] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    content: true,
    exams: true,
    people: false,
    quality: false,
  });

  // Always auto-expand whichever group holds the active tab
  useEffect(() => {
    const owner = navGroups.find((g) => g.items.includes(activeTab));
    if (owner) {
      setOpenGroups((prev) => (prev[owner.id] ? prev : { ...prev, [owner.id]: true }));
    }
  }, [activeTab, navGroups]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const query = navSearch.trim().toLowerCase();
  const pinned = visibleNavItems.filter((i) => i.id === 'overview' || i.id === 'logs' || i.id === 'aiWork');
  const pinnedHealth = visibleNavItems.find((i) => i.id === 'health');

  const filteredGroups = useMemo(() => {
    return navGroups
      .map((group) => {
        const items = visibleNavItems.filter(
          (item) =>
            group.items.includes(item.id) &&
            (!query ||
              item.label.toLowerCase().includes(query) ||
              item.caption.toLowerCase().includes(query) ||
              group.label.toLowerCase().includes(query)),
        );
        return { ...group, resolvedItems: items };
      })
      .filter((g) => g.resolvedItems.length > 0);
  }, [navGroups, visibleNavItems, query]);

  const badgeFor = (id: AdminTab): number | null => {
    if (!opsData || activeTab !== id) return null;
    if (id === 'review') return opsData.questions?.length ?? null;
    if (id === 'reports') return opsData.reports?.length ?? null;
    if (id === 'support') return (opsData.count ?? opsData.cases?.length) ?? null;
    if (id === 'incidents') return opsData.incidents?.length ?? null;
    if (id === 'aiReports') return opsData.reports?.length ?? null;
    if (id === 'battleReports') return opsData.reports?.length ?? null;
    return null;
  };

  return (
    <aside
      className={`hidden flex-col border-r border-white/[0.08] bg-[#301325] text-white transition-[width] duration-300 lg:flex ${
        isSidebarCollapsed ? 'w-[76px] px-2 py-5' : 'w-[268px] px-4 py-5'
      }`}
    >
      {/* Brand + Collapse */}
      <div className={`flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'} px-1`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#F28C28]/25 bg-[#FFF2DF] shadow-lg shadow-[#F28C28]/15">
            <img src="/prep404_square_logo_cream.png" alt="Prep404 Logo" className="h-full w-full object-contain" />
          </div>
          {!isSidebarCollapsed && (
            <div className="min-w-0 truncate">
              <div className="truncate font-bold tracking-tight text-white">Prep404</div>
              <div className="mt-0.5 truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#F28C28]">
                Admin Studio
              </div>
            </div>
          )}
        </div>
        {!isSidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {renderIcon('panel-left-close', 'h-4 w-4')}
          </button>
        )}
      </div>

      {isSidebarCollapsed && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={toggleSidebar}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/[0.1] text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {renderIcon('panel-left-open', 'h-4 w-4')}
          </button>
        </div>
      )}

      {/* Pinned Command Center: Overview + Grafana & Prometheus */}
      <div className="mt-5 space-y-1.5 px-0.5">
        {pinned.map((item) => (
          <Link
            key={item.id}
            href={adminPathForTab(item.id)}
            prefetch={false}
            title={isSidebarCollapsed ? `${item.label} — ${item.caption}` : undefined}
            aria-current={activeTab === item.id ? 'page' : undefined}
            className={`group flex min-h-11 w-full items-center ${
              isSidebarCollapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
            } rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              activeTab === item.id
                ? 'bg-[#FF7A36] text-white shadow-md shadow-[#FF7A36]/20'
                : 'text-white/75 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              {renderIcon(item.icon, 'h-4 w-4')}
            </span>
            {!isSidebarCollapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{item.label}</span>
                <span className="block truncate text-[10.5px] opacity-70">{item.caption}</span>
              </span>
            )}
          </Link>
        ))}

        {pinnedHealth && (
          <Link
            href={adminPathForTab('health')}
            prefetch={false}
            title={isSidebarCollapsed ? 'Grafana & Prometheus — Live Observability' : undefined}
            aria-current={activeTab === 'health' ? 'page' : undefined}
            className={`group flex min-h-11 w-full items-center ${
              isSidebarCollapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
            } rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              activeTab === 'health'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                : 'border border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-100 hover:bg-emerald-400/[0.14]'
            }`}
          >
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              {renderIcon('chart', 'h-4 w-4')}
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#301325]" />
            </span>
            {!isSidebarCollapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">Grafana &amp; Prometheus</span>
                <span className="block truncate text-[10.5px] opacity-80">Live AI &amp; system telemetry</span>
              </span>
            )}
          </Link>
        )}
      </div>

      {/* Quick Sidebar Filter */}
      {!isSidebarCollapsed && (
        <div className="mt-3 px-0.5">
          <input
            type="search"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Jump to section…"
            aria-label="Filter admin sections"
            className="h-9 w-full rounded-xl border border-white/[0.1] bg-black/20 px-3 text-xs text-white placeholder:text-white/40 focus:border-[#FF7A36] focus:outline-none"
          />
        </div>
      )}

      {/* Collapsible Workspace Groups */}
      <nav className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-0.5" aria-label="Admin navigation">
        {filteredGroups.map((group) => {
          const isOpen = Boolean(query) || isSidebarCollapsed || openGroups[group.id];
          return (
            <div key={group.id} className="space-y-1">
              {!isSidebarCollapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/45 transition-colors hover:bg-white/[0.04] hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  <span>{group.label}</span>
                  <span className="text-[11px] font-normal">{isOpen ? '▾' : '▸'}</span>
                </button>
              ) : (
                <div className="mx-2 my-1.5 h-px bg-white/[0.08]" />
              )}

              {isOpen &&
                group.resolvedItems.map((item) => {
                  const active = activeTab === item.id;
                  const countBadge = badgeFor(item.id);
                  return (
                    <Link
                      key={item.id}
                      href={adminPathForTab(item.id)}
                      prefetch={false}
                      title={
                        isSidebarCollapsed
                          ? `${item.label}${countBadge != null && countBadge > 0 ? ` (${countBadge})` : ''}`
                          : undefined
                      }
                      aria-current={active ? 'page' : undefined}
                      className={`group relative flex min-h-10 w-full items-center ${
                        isSidebarCollapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
                      } rounded-xl py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                        active
                          ? 'bg-[#FF7A36] font-semibold text-white'
                          : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <span
                        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          active ? 'text-white' : 'text-white/55 group-hover:text-white'
                        }`}
                      >
                        {renderIcon(item.icon, 'h-4 w-4')}
                        {isSidebarCollapsed && countBadge != null && countBadge > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#FF7A36] ring-2 ring-[#301325]" />
                        )}
                      </span>
                      {!isSidebarCollapsed && (
                        <>
                          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium leading-snug">
                            {item.label}
                          </span>
                          {countBadge != null && countBadge > 0 && (
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                active ? 'bg-white text-[#FF7A36]' : 'bg-[#FF7A36] text-white'
                              }`}
                            >
                              {countBadge}
                            </span>
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>

      {/* Staff Profile Footer */}
      {!isSidebarCollapsed ? (
        <Link
          href={adminPathForTab('profile')}
          prefetch={false}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className={`mt-3 block rounded-2xl border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${activeTab === 'profile' ? 'border-[#FF7A36] bg-black/30' : 'border-white/[0.08] bg-black/20 hover:bg-black/30'}`}
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Staff workspace
          </div>
          <div className="mt-2 truncate text-xs font-medium text-white">{staffUser.email || 'Signed-in staff'}</div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wider text-white/50">
            {staffUser.role.replace('_', ' ')}
          </div>
          <div className="mt-1.5 text-[11px] font-semibold text-[#FFB68A]">Your profile</div>
        </Link>
      ) : (
        <Link
          href={adminPathForTab('profile')}
          prefetch={false}
          aria-label="Your profile"
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className="mt-3 flex flex-col items-center rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          title={`Your profile: ${staffUser.email || 'Staff'} (${staffUser.role.replace('_', ' ')})`}
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF7A36]/20 text-xs font-bold text-[#FF7A36]">
            {(staffUser.email?.[0] || 'S').toUpperCase()}
            <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#301325]" />
          </div>
        </Link>
      )}
    </aside>
  );
}
