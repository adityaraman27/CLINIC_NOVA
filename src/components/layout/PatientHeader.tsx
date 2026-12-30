import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { BrandMark } from '../common/BrandMark';

interface PatientHeaderProps {
  unreadCount?: number;
  rightSlot?: React.ReactNode;
}

export function PatientHeader({ unreadCount = 0, rightSlot }: PatientHeaderProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/patient/dashboard', label: 'Dashboard' },
    { to: '/patient/doctors', label: 'Find a Doctor' },
    { to: '/patient/queue', label: 'Live Queue' },
    { to: '/patient/prescriptions', label: 'Prescriptions' },
  ];

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="bg-light-surface-container-lowest border-b border-light-outline-variant sticky top-0 z-30 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8 min-w-0">
          <BrandMark to="/" />
          <nav className="hidden md:flex items-center gap-6" aria-label="Patient Navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `font-label text-label-lg whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-light-primary font-semibold'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {rightSlot}
          <Link
            to="/patient/notifications"
            className="relative inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface hover:border-light-primary"
            aria-label="Notifications"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          {user && (
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-light-outline-variant">
              <Avatar src={user.avatarUrl} name={user.name} className="w-9 h-9" />
              <div className="leading-tight">
                <p className="font-label text-label-lg text-light-on-surface whitespace-nowrap">
                  {user.name}
                </p>
                <p className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                  {user.patientCode ? `Patient ID: ${user.patientCode}` : user.role}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign Out"
                className="ml-1 w-8 h-8 rounded hover:bg-light-surface-container-low text-light-on-surface-variant hover:text-error flex items-center justify-center"
                aria-label="Sign Out"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant text-light-on-surface"
            aria-label="Toggle Menu"
          >
            <span className="material-symbols-outlined text-[22px]">
              {mobileOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-light-outline-variant bg-light-surface-container-lowest px-4 py-3 flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `px-3 py-2.5 rounded font-label text-label-lg ${
                  isActive
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <NavLink
            to="/patient/notifications"
            onClick={() => setMobileOpen(false)}
            className="px-3 py-2.5 rounded font-label text-label-lg text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            Notifications & Feedback
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 px-3 py-2.5 rounded text-left font-label text-label-lg text-error hover:bg-error-container/50"
          >
            Sign Out
          </button>
        </div>
      )}
    </header>
  );
}
