import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/common/Avatar';
import { PatientHeader } from '../../components/layout/PatientHeader';
import { api, getTodayYmd } from '../../services/api';
import { Doctor } from '../../types';

export function FindDoctorPage() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('All Specializations');
  const [filterMode, setFilterMode] = useState('ALL');

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { date: getTodayYmd() };
      if (search.trim()) params.search = search.trim();
      if (specialization !== 'All Specializations') params.specialization = specialization;
      if (filterMode === 'AVAILABLE_TODAY') params.availability = 'AVAILABLE_TODAY';
      if (filterMode === 'UNDER_600' || filterMode === '600_1000') params.fee = filterMode;
      const res = await api.get<{ doctors: Doctor[] }>('/doctors', { params });
      setDoctors(res.data.doctors);
    } finally {
      setLoading(false);
    }
  }, [search, specialization, filterMode]);

  useEffect(() => {
    const t = setTimeout(() => void fetchDoctors(), 150);
    return () => clearTimeout(t);
  }, [fetchDoctors]);

  function openBooking(doctorId: string, slot?: string) {
    const qs = new URLSearchParams({ doctorId });
    if (slot) qs.set('slot', slot);
    navigate(`/patient/book?${qs.toString()}`);
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <PatientHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Find a Doctor</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Choose from trusted specialists at ClinicNova Care Centre.
          </p>
        </div>

        {/* Search & Filter Bar */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative flex items-center md:col-span-2">
            <span className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor by name or specialization..."
              className="w-full rounded border border-light-outline-variant bg-light-surface pl-10 pr-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus-visible:ring-2 focus-visible:ring-light-primary focus:outline-none"
            />
          </div>
          <select
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus-visible:ring-2 focus-visible:ring-light-primary focus:outline-none"
          >
            <option>All Specializations</option>
            <option>General Medicine</option>
            <option>Pediatrics</option>
            <option>Cardiology</option>
          </select>
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus-visible:ring-2 focus-visible:ring-light-primary focus:outline-none"
          >
            <option value="ALL">All Availability &amp; Fees</option>
            <option value="AVAILABLE_TODAY">Available Today</option>
            <option value="UNDER_600">Fee: Under ₹600</option>
            <option value="600_1000">Fee: ₹600 – ₹1000</option>
          </select>
        </section>

        {/* Doctor Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 rounded-md bg-light-surface-container-low animate-pulse" />
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-10 text-center">
            <p className="font-title text-title-lg text-light-on-surface mb-1">No matching doctors found</p>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Try adjusting your search or clearing the specialization filter.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {doctors.map((doc) => {
              const bookedSet = new Set(doc.bookedSlots || []);
              const availSlots = doc.slots.filter((s) => !bookedSet.has(s)).slice(0, 3);
              return (
                <article
                  key={doc.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-5"
                >
                  <div className="flex items-start gap-4">
                    <Avatar
                      src={doc.profileImage}
                      name={doc.name}
                      rounded="md"
                      className="w-16 h-16"
                    />
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm mb-1 ${
                          doc.availability === 'AVAILABLE_TODAY'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {doc.availability === 'AVAILABLE_TODAY'
                          ? 'Available Today'
                          : doc.availability === 'AFTERNOON_ONLY'
                          ? 'Afternoon Slot'
                          : 'On Leave'}
                      </span>
                      <h2 className="font-title text-title-lg text-light-on-surface truncate">
                        {doc.name}
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        {doc.specialization} · {doc.experience} yrs exp
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-3 border-y border-light-outline-variant">
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      Consultation Fee
                    </span>
                    <span className="font-title text-title-md text-light-on-surface tabular-nums">
                      ₹{doc.consultationFee}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Next Available Slots
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {availSlots.length > 0 ? (
                        availSlots.map((slot, idx) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => openBooking(doc.id, slot)}
                            className={`px-3 py-1 rounded font-label text-label-sm tabular-nums ${
                              idx === 0
                                ? 'bg-light-primary-container text-light-on-primary-container hover:bg-light-primary hover:text-light-on-primary'
                                : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-primary-container'
                            }`}
                          >
                            {slot}
                          </button>
                        ))
                      ) : (
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          All slots booked for today
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBooking(doc.id, availSlots[0])}
                    className="w-full py-2.5 rounded bg-light-primary text-light-on-primary text-center font-label text-label-lg hover:opacity-95"
                  >
                    Book Appointment
                  </button>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
