import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/common/BrandMark';
import { getRoleHomeRoute, useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { UserRole } from '../types';

export function LoginPage() {
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [showResetNote, setShowResetNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(email, password);
      navigate(getRoleHomeRoute(u.role));
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoAccess(role: UserRole) {
    setError('');
    setLoadingRole(role);
    try {
      const u = await demoLogin(role);
      navigate(getRoleHomeRoute(u.role));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to open demo portal.'));
    } finally {
      setLoadingRole(null);
    }
  }

  const demoCards: {
    role: UserRole;
    title: string;
    subtitle: string;
    icon: string;
    toneClass: string;
  }[] = [
    {
      role: 'PATIENT',
      title: 'Patient Portal — Ananya Verma',
      subtitle: 'ananya.verma@example.in · Token A025',
      icon: 'person',
      toneClass: 'bg-light-primary-container text-light-on-primary-container',
    },
    {
      role: 'RECEPTIONIST',
      title: 'Receptionist Desk — Kavita Rao',
      subtitle: 'reception@clinicnova.in · Queue & Walk-ins',
      icon: 'support_agent',
      toneClass: 'bg-light-secondary-container text-light-on-secondary-container',
    },
    {
      role: 'DOCTOR',
      title: 'Doctor Workspace — Dr. Aarav Sharma',
      subtitle: 'dr.aarav@clinicnova.in · General Medicine',
      icon: 'stethoscope',
      toneClass: 'bg-light-primary-container text-light-on-primary-container',
    },
    {
      role: 'ADMIN',
      title: 'Clinic Admin — Rajesh Kulkarni',
      subtitle: 'admin@clinicnova.in · Analytics & Staff',
      icon: 'admin_panel_settings',
      toneClass: 'bg-light-surface-container-low text-light-on-surface',
    },
  ];

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 sm:px-6 h-16 flex items-center justify-between">
        <BrandMark to="/" />
        <Link
          to="/"
          className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface"
        >
          ← Back to Home
        </Link>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Email & Password Login Card */}
        <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 sm:p-8 shadow-sm">
          <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">
            Sign In to ClinicNova
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant mb-6">
            Use your email and password to access your role-specific dashboard.
          </p>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3 rounded bg-error-container text-on-error-container font-body text-body-md flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
              <span>{error}</span>
            </div>
          )}

          {showResetNote && (
            <div className="mb-5 p-3.5 rounded bg-light-primary-container text-light-on-primary-container font-body text-body-md">
              ClinicNova operates without paid OTP or external email relays. Please contact the Clinic Administrator or Front Desk to reset your account password securely.
            </div>
          )}

          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">Email Address</span>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@clinicnova.in"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">Password</span>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
                  lock
                </span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </div>
            </label>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-body-md text-light-on-surface-variant">Remember me</span>
              </label>
              <button
                type="button"
                onClick={() => setShowResetNote((v) => !v)}
                className="font-label text-label-lg text-light-primary hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? 'Signing In...' : 'Sign In to Dashboard'}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <span className="font-body text-body-md text-light-on-surface-variant">
              New to ClinicNova?
            </span>
            <Link to="/register" className="font-label text-label-lg text-light-primary hover:underline">
              Register New Patient Account
            </Link>
          </div>
        </section>

        {/* Demo Role Quick-Access */}
        <section className="lg:col-span-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface mb-1">
              Demo Role Access
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              For exhibition &amp; evaluation: jump directly into any of the four role dashboards.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {demoCards.map((card) => (
              <button
                key={card.role}
                type="button"
                disabled={loadingRole !== null}
                onClick={() => void handleDemoAccess(card.role)}
                className="text-left bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-4 flex items-center justify-between gap-4 disabled:opacity-60"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-11 h-11 rounded flex items-center justify-center shrink-0 ${card.toneClass}`}>
                    <span className="material-symbols-outlined text-[22px]">{card.icon}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-light-on-surface truncate">
                      {card.title}
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant truncate">
                      {card.subtitle}
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-light-primary shrink-0">
                  {loadingRole === card.role ? 'progress_activity' : 'arrow_forward'}
                </span>
              </button>
            ))}
          </div>

          <Link
            to="/display"
            className="mt-2 bg-light-on-surface text-light-surface-container-lowest rounded-md p-4 flex items-center justify-between hover:opacity-95"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[22px] text-light-secondary-container">tv</span>
              <div>
                <p className="font-title text-title-md">Bilingual Waiting-Room Display</p>
                <p className="font-body text-body-md opacity-80">Open full-screen EN / हिंदी TV view</p>
              </div>
            </div>
            <span className="material-symbols-outlined">open_in_new</span>
          </Link>
        </section>
      </main>
    </div>
  );
}
