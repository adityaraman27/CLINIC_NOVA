import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { BrandMark } from '../common/BrandMark';

export interface SidebarItem {
  key: string;
  label: string;
  icon: string;
  to?: string;
  active?: boolean;
  onClick?: () => void;
}

interface StaffSidebarLayoutProps {
  portalLabel: string;
  navItems: SidebarItem[];
  headerTitle: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  sidebarWidth?: 'sm' | 'md';
  userSubtitle?: string;
}

export function StaffSidebarLayout({
  portalLabel,
  navItems,
  headerTitle,
  headerActions,
  children,
  sidebarWidth = 'md',
  userSubtitle,
}: StaffSidebarLayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const widthClass = sidebarWidth === 'sm' ? 'w-60' : 'w-64';

  const renderSidebarContent = () => (
    <>
      <div className="flex flex-col gap-6">
        <div className="px-2">
          <BrandMark to="/" subtitle={portalLabel} />
        </div>
        <nav className="flex flex-col gap-1" aria-label={portalLabel}>
          {navItems.map((item) => {
            const cls = `flex items-center gap-3 px-3 py-2.5 rounded font-label text-label-lg whitespace-nowrap w-full text-left ${
              item.active
                ? 'bg-light-primary-container text-light-on-primary-container font-semibold'
                : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
            }`;
            if (item.to) {
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={cls}
                >
                  <span className="material-symbols-outlined text-[20px] shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  item.onClick?.();
                }}
                className={cls}
              >
                <span className="material-symbols-outlined text-[20px] shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-3">
        {user && (
          <div className="flex items-center gap-3 px-2">
            <Avatar
              src={user.avatarUrl}
              name={user.name}
              tone={user.role === 'RECEPTIONIST' ? 'teal' : 'blue'}
              className="w-9 h-9"
            />
            <div className="min-w-0">
              <p className="font-label text-label-lg text-light-on-surface truncate">{user.name}</p>
              <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                {userSubtitle || user.title || user.role}
              </p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2 rounded font-label text-label-sm text-light-on-surface-variant hover:bg-error-container/60 hover:text-on-error-container"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:flex ${widthClass} bg-light-surface-container-lowest border-r border-light-outline-variant min-h-screen flex-col justify-between p-4 shrink-0 sticky top-0 h-screen overflow-y-auto no-print`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-light-surface-container-lowest h-full flex flex-col justify-between p-4 shadow-xl overflow-y-auto">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 sm:px-6 min-h-16 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant text-light-on-surface"
              aria-label="Open navigation menu"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            <h1 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface truncate">
              {headerTitle}
            </h1>
          </div>
          {headerActions && <div className="flex flex-wrap items-center gap-2.5">{headerActions}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 min-w-0">{children}</main>
      </div>
    </div>
  );
}
