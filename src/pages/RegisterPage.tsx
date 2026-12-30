import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/common/BrandMark';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';

export function RegisterPage() {
  const { register, language, setLanguage } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    mobile: '',
    email: '',
    age: '',
    gender: 'Female',
    password: '',
    confirmPassword: '',
    agree: true,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.agree) {
      setError('Please accept the clinic privacy terms to continue.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        name: form.name,
        mobile: form.mobile,
        email: form.email,
        age: form.age,
        gender: form.gender,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      navigate('/patient/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 sm:px-6 h-16 flex items-center justify-between">
        <BrandMark to="/" />
        <div className="flex items-center gap-4">
          <div className="inline-flex rounded border border-light-outline-variant bg-light-surface p-0.5" role="group">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1 rounded font-label text-label-sm ${
                language === 'en' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-3 py-1 rounded font-label text-label-sm ${
                language === 'hi' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
              }`}
            >
              हिंदी
            </button>
          </div>
          <Link to="/login" className="font-label text-label-lg text-light-primary hover:underline">
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 sm:p-8 shadow-sm">
          <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">
            Create Patient Account
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant mb-6">
            Register once with ClinicNova Care Centre to book appointments, track live queues, and access digital prescriptions.
          </p>

          {error && (
            <div role="alert" className="mb-5 p-3 rounded bg-error-container text-on-error-container font-body text-body-md">
              {error}
            </div>
          )}

          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Full Name</span>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Ananya Verma"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Mobile Number (Contact Only)</span>
                <input
                  type="tel"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  placeholder="+91 98450 12345"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">Email Address</span>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="ananya.verma@example.in"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Age</span>
                <input
                  type="number"
                  min={1}
                  max={119}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  placeholder="29"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Gender</span>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other / Prefer not to say</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Password</span>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
                    lock
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Create password (min 6 chars)"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                  />
                </div>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Confirm Password</span>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
                    lock_reset
                  </span>
                  <input
                    type="password"
                    required
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    placeholder="Repeat password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                  />
                </div>
              </label>
            </div>

            <label className="inline-flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.agree}
                onChange={(e) => setForm({ ...form, agree: e.target.checked })}
                className="mt-0.5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span className="font-body text-body-md text-light-on-surface-variant">
                I agree to ClinicNova Care Centre&apos;s privacy terms for storing my clinical records and appointment history.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? 'Creating Account...' : 'Create Patient Account'}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <span className="font-body text-body-md text-light-on-surface-variant">
              Already registered?
            </span>
            <Link to="/login" className="font-label text-label-lg text-light-primary hover:underline">
              Sign In with Email &amp; Password
            </Link>
          </div>
        </section>

        <aside className="lg:col-span-5 flex flex-col gap-5">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">verified_user</span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">Direct Email Sign-Up</h2>
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  No OTP or external SMS required
                </p>
              </div>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Your account is created immediately with email and password. Mobile number is saved purely for front-desk emergency contact during clinic hours.
            </p>
            <ul className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-light-secondary text-[20px]">
                  confirmation_number
                </span>
                <span className="font-body text-body-md">Automatic sequential token numbers</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-light-secondary text-[20px]">schedule</span>
                <span className="font-body text-body-md">Rule-based live waiting-time updates</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-light-secondary text-[20px]">
                  prescriptions
                </span>
                <span className="font-body text-body-md">Digital prescriptions &amp; visit history</span>
              </li>
            </ul>
          </article>

          <article className="bg-light-primary-container text-light-on-primary-container rounded-md p-5 flex flex-col gap-1.5">
            <span className="font-label text-label-sm">Clinic Location</span>
            <p className="font-title text-title-md">ClinicNova Care Centre</p>
            <p className="font-body text-body-md">
              100 Feet Road, Indiranagar, Bengaluru · Reg: KA-MED-2026-884
            </p>
          </article>
        </aside>
      </main>
    </div>
  );
}
