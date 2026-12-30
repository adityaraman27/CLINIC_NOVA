import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/common/BrandMark';
import { ClinicAssistantWidget } from '../components/common/ClinicAssistantWidget';
import { getRoleHomeRoute, useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { ClinicSettings, STITCH_HERO_IMAGE, UserRole } from '../types';

export function LandingPage() {
  const { language, setLanguage, user, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [clinic, setClinic] = useState<ClinicSettings | null>(null);
  const [heroBroken, setHeroBroken] = useState(false);

  useEffect(() => {
    api
      .get<{ clinic: ClinicSettings }>('/clinic/public')
      .then((res) => setClinic(res.data.clinic))
      .catch(() => {});
  }, []);

  async function openPortal(role: UserRole) {
    if (user && user.role === role) {
      navigate(getRoleHomeRoute(role));
      return;
    }
    try {
      await demoLogin(role);
      navigate(getRoleHomeRoute(role));
    } catch {
      navigate('/login');
    }
  }

  const isHi = language === 'hi';

  const features = [
    {
      icon: 'event_available',
      tone: 'blue',
      title: isHi ? 'आसान अपॉइंटमेंट बुकिंग' : 'Easy Appointment Booking',
      desc: isHi
        ? 'डॉक्टर खोज, तिथि चयन और तुरंत स्लॉट कन्फर्मेशन के साथ 5-चरणीय बुकिंग।'
        : '5-step guided booking with doctor search, date picker, and instant slot confirmation.',
    },
    {
      icon: 'confirmation_number',
      tone: 'teal',
      title: isHi ? 'स्मार्ट डिजिटल टोकन' : 'Smart Digital Tokens',
      desc: isHi
        ? 'बिना किसी QR झंझट के स्वचालित क्रमिक टोकन नंबर और अद्वितीय अपॉइंटमेंट ID।'
        : 'Automatic sequential token numbers and unique appointment IDs without QR clutter.',
    },
    {
      icon: 'groups',
      tone: 'blue',
      title: isHi ? 'लाइव कतार ट्रैकिंग' : 'Live Queue Tracking',
      desc: isHi
        ? 'वर्तमान में चल रहा टोकन और आगे प्रतीक्षारत रोगियों की रीयल-टाइम जानकारी।'
        : 'Real-time queue progress showing currently serving token and patients ahead.',
    },
    {
      icon: 'schedule',
      tone: 'teal',
      title: isHi ? 'स्मार्ट प्रतीक्षा-समय अनुमान' : 'Intelligent Waiting-Time Prediction',
      desc: isHi
        ? 'डॉक्टर की गति, कतार की गहराई और देरी के आधार पर नियम-आधारित समय अनुमान।'
        : 'Rule-based wait estimates calculated from consultation pace, queue depth, and delays.',
    },
    {
      icon: 'clinical_notes',
      tone: 'blue',
      title: isHi ? 'डिजिटल मेडिकल रिकॉर्ड' : 'Digital Medical Records',
      desc: isHi
        ? 'कालानुक्रमिक परामर्श इतिहास, लैब सुझाव और डाउनलोड करने योग्य प्रिस्क्रिप्शन।'
        : 'Chronological consultation history, lab recommendations, and downloadable prescriptions.',
    },
    {
      icon: 'route',
      tone: 'teal',
      title: isHi ? 'सरल रोगी यात्रा' : 'Seamless Patient Journey',
      desc: isHi
        ? 'चेक-इन से लेकर परामर्श पूर्ण होने और फॉलो-अप तक स्पष्ट दृश्यता।'
        : 'End-to-end visibility from check-in to consultation completion and follow-up.',
    },
  ];

  const steps = [
    {
      num: 'Step 1',
      tone: 'blue',
      title: isHi ? 'पंजीकरण या लॉगिन' : 'Register or Login',
      desc: isHi
        ? 'अंग्रेजी या हिंदी समर्थन के साथ सरल ईमेल और पासवर्ड साइन-इन।'
        : 'Simple email and password sign-in with English or Hindi support.',
    },
    {
      num: 'Step 2',
      tone: 'blue',
      title: isHi ? 'डॉक्टर खोजें' : 'Find a Doctor',
      desc: isHi
        ? 'विशेषज्ञता, उपलब्धता और परामर्श शुल्क के अनुसार फ़िल्टर करें।'
        : 'Filter by specialization, availability, and consultation fee.',
    },
    {
      num: 'Step 3',
      tone: 'blue',
      title: isHi ? 'अपॉइंटमेंट बुक करें' : 'Book Appointment',
      desc: isHi
        ? 'अपना स्लॉट चुनें और तुरंत क्रमिक टोकन नंबर प्राप्त करें।'
        : 'Pick your slot and receive your sequential Token Number.',
    },
    {
      num: 'Step 4',
      tone: 'teal',
      title: isHi ? 'कतार ट्रैक करें' : 'Track Your Queue',
      desc: isHi
        ? 'लाइव टोकन गति और आने की सिफारिश देखें।'
        : 'Monitor live token movement and arrival recommendations.',
    },
    {
      num: 'Step 5',
      tone: 'teal',
      title: isHi ? 'परामर्श पूर्ण करें' : 'Complete Consultation',
      desc: isHi
        ? 'अपना डिजिटल प्रिस्क्रिप्शन प्राप्त करें और अनुभव साझा करें।'
        : 'Receive your digital prescription and share visit feedback.',
    },
  ];

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandMark to="/" />

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
            <a href="#top" className="font-label text-label-lg text-light-primary whitespace-nowrap">
              {isHi ? 'होम' : 'Home'}
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
            >
              {isHi ? 'कैसे काम करता है' : 'How It Works'}
            </a>
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
            >
              {isHi ? 'विशेषताएं' : 'Features'}
            </a>
            <a
              href="#for-clinics"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
            >
              {isHi ? 'क्लीनिक के लिए' : 'For Clinics'}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5"
              role="group"
              aria-label="Language Selector"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                  language === 'en'
                    ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                  language === 'hi'
                    ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                हिंदी
              </button>
            </div>
            <Link
              to="/login"
              className="px-3 sm:px-4 py-2 rounded font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
            >
              {isHi ? 'लॉगिन' : 'Login'}
            </Link>
            <Link
              to="/register"
              className="px-3 sm:px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 whitespace-nowrap"
            >
              {isHi ? 'शुरू करें' : 'Get Started'}
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container">
              <span className="material-symbols-outlined text-[16px]">verified</span>
              <span className="font-label text-label-sm">
                {isHi
                  ? 'स्मार्ट क्लीनिक। बेहतर रोगी अनुभव।'
                  : 'Smarter Clinics. Better Patient Experiences.'}
              </span>
            </div>

            <h1 className="font-display text-display-lg-mobile sm:text-display-lg text-light-on-surface text-balance">
              {isHi ? 'आपकी स्वास्थ्य यात्रा, अब सरल।' : 'Your Healthcare Journey, Simplified.'}
            </h1>

            <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
              {isHi
                ? 'अपॉइंटमेंट बुक करें, लाइव कतार ट्रैक करें, प्रतीक्षा समय जानें और अपना डिजिटल प्रिस्क्रिप्शन एक ही स्थान पर प्राप्त करें।'
                : 'Book appointments, track your queue, know your waiting time, and manage your healthcare journey — all in one place. Designed for modern Indian clinics and patients.'}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate(user?.role === 'PATIENT' ? '/patient/doctors' : '/register')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  calendar_add_on
                </span>
                <span>{isHi ? 'अपॉइंटमेंट बुक करें' : 'Book an Appointment'}</span>
              </button>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
              >
                <span>{isHi ? 'यह कैसे काम करता है' : 'Explore How It Works'}</span>
              </a>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-4 border-t border-light-outline-variant">
              <div>
                <p className="font-headline text-headline-md text-light-primary tabular-nums">100%</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isHi ? 'लाइव टोकन स्पष्टता' : 'Live Token Clarity'}
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-light-secondary tabular-nums">~35 min</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isHi ? 'प्रतीक्षा-समय अनुमान' : 'Wait-Time Accuracy'}
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">4 Roles</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isHi ? 'एकीकृत देखभाल' : 'Connected Care'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 shadow-sm">
              {!heroBroken ? (
                <img
                  src={STITCH_HERO_IMAGE}
                  alt="Patient tracking live clinic queue on smartphone"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroBroken(true)}
                  className="w-full h-[320px] sm:h-[380px] object-cover rounded-md"
                />
              ) : (
                <div className="w-full h-[320px] sm:h-[380px] rounded-md bg-gradient-to-br from-light-primary-container via-light-surface-container-low to-light-secondary-container flex flex-col items-center justify-center p-8 text-center gap-3">
                  <span className="material-symbols-outlined text-[56px] text-light-primary">
                    local_hospital
                  </span>
                  <p className="font-headline text-headline-md text-light-on-surface">
                    {clinic?.name || 'ClinicNova Care Centre'}
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Live Token & Queue Tracking System
                  </p>
                </div>
              )}

              <div className="mt-4 p-4 rounded bg-light-surface flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-md tabular-nums whitespace-nowrap">
                    Token A025
                  </span>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">Dr. Aarav Sharma</p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Currently Serving A018 · Room 204
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm tabular-nums whitespace-nowrap">
                  Est. ~28 min
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Key Features (6 Cards) */}
        <section id="features" className="bg-light-surface-container-lowest border-y border-light-outline-variant py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="font-headline text-headline-lg text-light-on-surface mb-2">
                {isHi ? 'एक आधुनिक क्लीनिक की हर आवश्यकता' : 'Everything a Modern Clinic Needs'}
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant">
                Built around open-source reliability with zero external SMS, OTP, or payment friction.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {features.map((f) => (
                <article
                  key={f.title}
                  className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-3"
                >
                  <div
                    className={`w-10 h-10 rounded flex items-center justify-center ${
                      f.tone === 'teal'
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : 'bg-light-primary-container text-light-on-primary-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">{f.icon}</span>
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface">{f.title}</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">{f.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works (5 Steps) */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-headline text-headline-lg text-light-on-surface mb-2">
              {isHi ? 'यह कैसे काम करता है' : 'How It Works'}
            </h2>
            <p className="font-body text-body-lg text-light-on-surface-variant">
              Five clear steps from booking at home to walking out with your digital prescription.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {steps.map((s) => (
              <div
                key={s.num}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-2"
              >
                <span
                  className={`font-mono text-mono-md ${
                    s.tone === 'teal' ? 'text-light-secondary' : 'text-light-primary'
                  }`}
                >
                  {s.num}
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">{s.title}</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Benefits & Role Access */}
        <section id="for-clinics" className="bg-light-surface-container-lowest border-t border-light-outline-variant py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-3">
              <h3 className="font-title text-title-lg text-light-on-surface">
                {isHi ? 'रोगियों के लिए' : 'For Patients'}
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Arrive right on time, avoid crowded waiting rooms, and access every prescription digitally.
              </p>
              <button
                type="button"
                onClick={() => void openPortal('PATIENT')}
                className="mt-auto text-left font-label text-label-lg text-light-primary hover:underline"
              >
                Open Patient Portal →
              </button>
            </div>
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-3">
              <h3 className="font-title text-title-lg text-light-on-surface">
                {isHi ? 'डॉक्टरों के लिए' : 'For Doctors'}
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Distraction-free consultation workspace with patient history, allergies, and fast prescription builder.
              </p>
              <button
                type="button"
                onClick={() => void openPortal('DOCTOR')}
                className="mt-auto text-left font-label text-label-lg text-light-primary hover:underline"
              >
                Open Doctor Workspace →
              </button>
            </div>
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-6 flex flex-col gap-3">
              <h3 className="font-title text-title-lg text-light-on-surface">
                {isHi ? 'रिसेप्शन और एडमिन के लिए' : 'For Reception & Admins'}
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Manual check-in, walk-in tokens, bilingual waiting-room display, and clinic-wide analytics.
              </p>
              <div className="mt-auto flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => void openPortal('RECEPTIONIST')}
                  className="font-label text-label-lg text-light-primary hover:underline"
                >
                  Reception Desk →
                </button>
                <Link
                  to="/display"
                  className="font-label text-label-lg text-light-secondary hover:underline"
                >
                  Waiting-Room TV →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-light-surface-container-low border-t border-light-outline-variant py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-body text-body-md text-light-on-surface-variant">
            © 2026 {clinic?.name || 'ClinicNova Care Centre'} · {clinic?.address || 'Indiranagar, Bengaluru'}
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/display" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface">
              Waiting-Room Display
            </Link>
            <a href="#features" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface">
              Privacy Terms
            </a>
            <Link to="/login" className="font-label text-label-sm text-light-primary hover:underline">
              Demo Role Login
            </Link>
          </div>
        </div>
      </footer>

      <ClinicAssistantWidget />
    </div>
  );
}
