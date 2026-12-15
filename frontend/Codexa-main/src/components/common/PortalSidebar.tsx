import React from 'react';
import { LogOut, X } from 'lucide-react';
import { CodexaLogo } from './CodexaLogo';

export interface SidebarNavItem<T extends string> {
  id: T;
  label: string;
  icon: React.FC<{ className?: string }>;
  matchPages?: T[];
}

interface PortalSidebarProps<T extends string> {
  portalLabel: string;
  portalAccentColor?: string;
  navItems: SidebarNavItem<T>[];
  currentPage: T;
  onNavigate: (page: T) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userTitle: string;
  userSubtitle: string;
}

export function PortalSidebar<T extends string>({
  portalLabel,
  portalAccentColor = 'bg-[#3B82F6]',
  navItems,
  currentPage,
  onNavigate,
  onLogout,
  mobileOpen,
  onCloseMobile,
  userTitle,
  userSubtitle,
}: PortalSidebarProps<T>) {
  const handleItemClick = (id: T) => {
    onNavigate(id);
    onCloseMobile();
  };

  const content = (
    <div className="h-full flex flex-col justify-between bg-[#0F172A] text-white w-64 select-none border-r border-[#1E293B]">
      <div className="flex flex-col min-h-0 flex-1">
        <div className="h-11 px-3.5 border-b border-[#1E293B] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CodexaLogo size="sm" lightText />
            <span className="text-[11px] text-white/70 font-medium whitespace-nowrap border-l border-[#334155] pl-2">
              {portalLabel}
            </span>
          </div>
          {mobileOpen && (
            <button
              onClick={onCloseMobile}
              className="lg:hidden text-white/70 hover:text-white p-1 cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="p-2.5 space-y-0.5 overflow-y-auto flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              currentPage === item.id ||
              Boolean(item.matchPages && item.matchPages.includes(currentPage));

            return (
              <button
                key={item.id}
                onClick={() => handleItemClick(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] rounded-md transition-colors cursor-pointer relative ${
                  active
                    ? 'bg-[#1E293B] text-white font-medium'
                    : 'text-white/70 font-normal hover:text-white hover:bg-[#1E293B]/60'
                }`}
              >
                {active && (
                  <span className={`absolute left-0 top-1 bottom-1 w-0.5 ${portalAccentColor} rounded-r`} />
                )}
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-white' : 'text-white/55'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-2.5 border-t border-[#1E293B] space-y-1 shrink-0">
        <div className="px-2.5 py-1.5 bg-[#1E293B]/60 rounded-md border border-[#1E293B]">
          <p className="text-xs font-medium text-white truncate">{userTitle}</p>
          <p className="text-[11px] text-white/60 truncate">{userSubtitle}</p>
        </div>

        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-white/70 hover:text-white hover:bg-[#1E293B]/60 rounded-md transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-full">{content}</aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/45 z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 transform lg:hidden transition-transform duration-150 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {content}
      </div>
    </>
  );
}
