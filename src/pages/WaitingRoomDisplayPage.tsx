import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/common/BrandMark';
import { PriorityBadge } from '../components/common/StatusBadge';
import { api, getClinicSocket } from '../services/api';
import { PriorityLevel } from '../types';

interface DisplayRoom {
  doctorId: string;
  doctorName: string;
  specialization: string;
  roomNumber: string;
  currentDelayMinutes: number;
  delayReason?: string;
  nowServing: {
    tokenNumber: string;
    patientName: string;
    priority: PriorityLevel;
  } | null;
  upNext: Array<{
    tokenNumber: string;
    patientName: string;
    priority: PriorityLevel;
    bookingType: 'ONLINE' | 'WALK_IN';
    estimatedWaitMinutes: number;
    status: string;
  }>;
}

interface DisplayPayload {
  clinicName: string;
  displayMode: 'bilingual' | 'en';
  updatedAt: string;
  rooms: DisplayRoom[];
}

export function WaitingRoomDisplayPage() {
  const [data, setData] = useState<DisplayPayload | null>(null);
  const [mode, setMode] = useState<'bilingual' | 'en'>('bilingual');
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());
  const lastAnnouncedRef = useRef<string>('');

  const announceToken = useCallback(
    (room: DisplayRoom, force = false) => {
      if (!room.nowServing) return;
      const key = `${room.roomNumber}:${room.nowServing.tokenNumber}`;
      if (!force && lastAnnouncedRef.current === key) return;
      lastAnnouncedRef.current = key;

      const enText = `Token ${room.nowServing.tokenNumber}, please proceed to Room ${room.roomNumber} for ${room.doctorName}.`;
      const hiText = `टोकन नंबर ${room.nowServing.tokenNumber}, कृपया रूम ${room.roomNumber} में पधारें।`;

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const uEn = new SpeechSynthesisUtterance(enText);
          uEn.lang = 'en-IN';
          uEn.rate = 0.92;
          window.speechSynthesis.speak(uEn);
          if (mode === 'bilingual') {
            const uHi = new SpeechSynthesisUtterance(hiText);
            uHi.lang = 'hi-IN';
            uHi.rate = 0.9;
            window.speechSynthesis.speak(uHi);
          }
          setSpeechNotice(`Announced: ${room.nowServing.tokenNumber} → Room ${room.roomNumber}`);
        } catch {
          setSpeechNotice(`Visual alert: ${room.nowServing.tokenNumber} → Room ${room.roomNumber}`);
        }
      } else {
        setSpeechNotice(`Visual alert (speech unavailable): ${room.nowServing.tokenNumber} → Room ${room.roomNumber}`);
      }
    },
    [mode]
  );

  const loadDisplay = useCallback(async () => {
    try {
      const res = await api.get<DisplayPayload>('/display/public');
      setData(res.data);
      const firstServing = res.data.rooms.find((r) => r.nowServing);
      if (speechEnabled && firstServing) {
        announceToken(firstServing, false);
      }
    } catch {
      // Keep previous display frame silently on transient network error
    }
  }, [speechEnabled, announceToken]);

  useEffect(() => {
    loadDisplay();
    const pollId = window.setInterval(loadDisplay, 15000);
    return () => window.clearInterval(pollId);
  }, [loadDisplay]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const socket = getClinicSocket();
    socket.emit('join:display');
    const events = [
      'queueUpdated',
      'consultationStarted',
      'consultationCompleted',
      'patientCheckedIn',
      'waitingTimeUpdated',
      'priorityChanged',
      'appointmentCancelled',
    ];
    events.forEach((ev) => socket.on(ev, loadDisplay));
    return () => {
      events.forEach((ev) => socket.off(ev, loadDisplay));
    };
  }, [loadDisplay]);

  const rooms = data?.rooms || [];
  const primaryRoom = rooms.find((r) => r.nowServing) || rooms[0] || null;
  const secondaryRooms = primaryRoom ? rooms.filter((r) => r.doctorId !== primaryRoom.doctorId) : [];

  const combinedUpNext = rooms
    .flatMap((r) =>
      r.upNext.map((item) => ({
        ...item,
        roomNumber: r.roomNumber,
        doctorName: r.doctorName,
      }))
    )
    .slice(0, 8);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Top Broadcast Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-white rounded px-2.5 py-1.5">
            <BrandMark to="/" subtitle={mode === 'bilingual' ? 'कतार प्रदर्शन बोर्ड' : 'Waiting Room Board'} />
          </div>
          <div className="hidden sm:block">
            <h1 className="font-headline text-title-lg text-white">
              {data?.clinicName || 'ClinicNova Care Centre'}
            </h1>
            <p className="font-label text-label-sm text-teal-300">
              {mode === 'bilingual'
                ? 'Live Waiting-Room Display · लाइव प्रतीक्षा कक्ष बोर्ड'
                : 'Live Waiting-Room Queue Display'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'bilingual' ? 'en' : 'bilingual'))}
            className="px-3 py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 font-label text-label-sm text-slate-100"
          >
            {mode === 'bilingual' ? 'EN + हिंदी' : 'English Only'}
          </button>

          <button
            type="button"
            onClick={() => {
              setSpeechEnabled((prev) => {
                const next = !prev;
                if (next && primaryRoom?.nowServing) {
                  setTimeout(() => announceToken(primaryRoom, true), 50);
                }
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm ${
              speechEnabled
                ? 'bg-teal-600 border-teal-500 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">
              {speechEnabled ? 'volume_up' : 'volume_off'}
            </span>
            <span>{speechEnabled ? 'Browser Speech: ON' : 'Browser Speech: OFF'}</span>
          </button>

          <div className="text-right font-mono tabular-nums pl-2 border-l border-slate-700">
            <p className="text-title-lg font-bold leading-none">
              {nowClock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-[11px] text-slate-400">
              {nowClock.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}
            </p>
          </div>

          <Link
            to="/"
            className="px-3 py-1.5 rounded border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 font-label text-label-sm"
          >
            Exit
          </Link>
        </div>
      </header>

      {speechNotice && (
        <div className="bg-teal-900/60 border-b border-teal-700/60 px-6 py-2 text-center font-label text-label-sm text-teal-100">
          {speechNotice}
        </div>
      )}

      {/* Main Broadcast Grid */}
      <main className="flex-1 p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start max-w-[1600px] w-full mx-auto">
        {/* Left: Hero Now Serving + Other Rooms */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-md p-6 sm:p-10 flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-label text-label-lg uppercase tracking-[0.14em] text-teal-300">
                  {mode === 'bilingual' ? 'NOW SERVING · अभी बुलाया जा रहा है' : 'NOW SERVING'}
                </p>
                {primaryRoom && (
                  <p className="font-body text-body-md text-slate-300 mt-1">
                    {primaryRoom.doctorName} · {primaryRoom.specialization}
                  </p>
                )}
              </div>
              {primaryRoom && (
                <div className="px-4 py-2 rounded bg-blue-600 text-white font-headline text-title-lg">
                  Room {primaryRoom.roomNumber}
                </div>
              )}
            </div>

            {primaryRoom?.nowServing ? (
              <div className="bg-slate-950/70 border border-slate-700/80 rounded-md p-6 sm:p-8 text-center flex flex-col items-center gap-3">
                <p className="font-mono font-bold text-[72px] sm:text-[108px] leading-none tracking-tight tabular-nums text-white">
                  {primaryRoom.nowServing.tokenNumber}
                </p>
                <p className="font-headline text-headline-md sm:text-headline-lg text-slate-100">
                  {primaryRoom.nowServing.patientName}
                </p>
                <p className="font-body text-body-lg text-teal-300">
                  {mode === 'bilingual'
                    ? `Please proceed to Room ${primaryRoom.roomNumber} · कृपया रूम ${primaryRoom.roomNumber} में जाएं`
                    : `Please proceed to Room ${primaryRoom.roomNumber}`}
                </p>
                <button
                  type="button"
                  onClick={() => announceToken(primaryRoom, true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 font-label text-label-sm text-slate-100"
                >
                  <span className="material-symbols-outlined text-[18px]">campaign</span>
                  <span>Announce Token Again</span>
                </button>
              </div>
            ) : (
              <div className="bg-slate-950/60 border border-slate-800 rounded-md p-10 text-center">
                <p className="font-headline text-headline-md text-slate-300">
                  {mode === 'bilingual'
                    ? 'Waiting for next patient · अगले मरीज की प्रतीक्षा है'
                    : 'Waiting for next patient'}
                </p>
              </div>
            )}

            {primaryRoom && primaryRoom.currentDelayMinutes > 0 && (
              <div className="bg-amber-900/40 border border-amber-600/60 rounded px-4 py-3 text-amber-200 font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px]">schedule</span>
                <span>
                  Schedule Delay: +{primaryRoom.currentDelayMinutes} min
                  {primaryRoom.delayReason ? ` — ${primaryRoom.delayReason}` : ''}
                </span>
              </div>
            )}
          </div>

          {/* Secondary Rooms */}
          {secondaryRooms.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {secondaryRooms.map((room) => (
                <div
                  key={room.doctorId}
                  className="bg-slate-900 border border-slate-800 rounded-md p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded bg-slate-800 font-mono text-label-sm text-teal-300">
                      Room {room.roomNumber}
                    </span>
                    <span className="font-label text-label-sm text-slate-400">
                      {room.specialization}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-mono font-bold text-display-md tabular-nums text-white">
                      {room.nowServing ? room.nowServing.tokenNumber : '—'}
                    </span>
                    <span className="font-body text-body-sm text-slate-300 truncate">
                      {room.nowServing ? room.nowServing.patientName : 'Ready'}
                    </span>
                  </div>
                  <p className="font-label text-label-sm text-slate-400">
                    {room.doctorName}
                    {room.currentDelayMinutes > 0 ? ` · +${room.currentDelayMinutes}m delay` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Up Next Queue List */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-md p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-white">
              {mode === 'bilingual' ? 'Up Next · अगला क्रम' : 'Up Next'}
            </h2>
            <p className="font-body text-body-sm text-slate-400">
              {mode === 'bilingual'
                ? 'Please wait near your assigned room · कृपया अपने निर्धारित कक्ष के पास प्रतीक्षा करें'
                : 'Please wait near your assigned consultation room'}
            </p>
          </div>

          {combinedUpNext.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-700 rounded text-slate-400 font-body text-body-sm">
              No patients waiting right now.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {combinedUpNext.map((item, idx) => (
                <div
                  key={`${item.roomNumber}-${item.tokenNumber}-${idx}`}
                  className="bg-slate-800/80 border border-slate-700 rounded-md px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono font-bold text-headline-md text-teal-300 tabular-nums shrink-0">
                      {item.tokenNumber}
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-body-md font-medium text-white truncate">
                        {item.patientName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-label text-label-sm text-slate-400">
                          Room {item.roomNumber}
                        </span>
                        {item.priority !== 'NORMAL' && <PriorityBadge priority={item.priority} />}
                        {item.bookingType === 'WALK_IN' && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-700 text-slate-200 font-label text-[10px]">
                            Walk-in
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-semibold text-body-md tabular-nums text-amber-300">
                      ~{item.estimatedWaitMinutes} min
                    </p>
                    <p className="font-label text-[11px] text-slate-400">Est. wait</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
