import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  suggestions?: string[];
  actionRoute?: string;
  actionLabel?: string;
}

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  sender: 'assistant',
  text: 'Welcome to ClinicNova! Ask me how to book an appointment, check available doctors & fees, live queue wait times, or clinic hours.',
  suggestions: [
    'How to book an appointment?',
    'Find a doctor',
    'Check live queue & wait time',
    'Clinic working hours',
  ],
};

export function ClinicAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const navigate = useNavigate();

  async function askQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed },
    ]);
    setInput('');
    setSending(true);
    try {
      const res = await api.post<{
        answer: string;
        suggestions?: string[];
        actionRoute?: string;
        actionLabel?: string;
      }>('/assistant', { message: trimmed });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: res.data.answer,
          suggestions: res.data.suggestions,
          actionRoute: res.data.actionRoute,
          actionLabel: res.data.actionLabel,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          sender: 'assistant',
          text: 'Unable to reach clinic helpdesk right now. Please try again.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askQuestion(input);
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print">
      {open && (
        <div
          role="dialog"
          aria-label="ClinicNova Help Assistant"
          className="mb-3 w-[340px] max-w-[calc(100vw-2rem)] bg-light-surface-container-lowest border border-light-outline-variant rounded-lg shadow-lg overflow-hidden flex flex-col max-h-[460px]"
        >
          <div className="px-4 py-3 bg-light-primary text-light-on-primary flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px]">support_agent</span>
              <span className="font-title text-title-md">ClinicNova Help</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help assistant"
              className="w-7 h-7 rounded hover:bg-white/15 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-light-surface">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-2 ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`px-3.5 py-2.5 rounded-md font-body text-body-md max-w-[90%] ${
                    m.sender === 'user'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  {m.text}
                </div>
                {m.actionRoute && m.actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(m.actionRoute!);
                    }}
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    {m.actionLabel} →
                  </button>
                )}
                {m.suggestions && m.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void askQuestion(s)}
                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary font-label text-label-sm text-light-on-surface"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-3 bg-light-surface-container-lowest border-t border-light-outline-variant flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about hours, booking, queue..."
              className="flex-1 rounded border border-light-outline-variant bg-light-surface px-3 py-2 font-body text-body-md focus:border-light-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send message"
              className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 hover:opacity-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg shadow-md hover:opacity-95 ml-auto"
      >
        <span className="material-symbols-outlined text-[20px]">
          {open ? 'close' : 'help'}
        </span>
        <span className="hidden sm:inline">{open ? 'Close Help' : 'Clinic Help'}</span>
      </button>
    </div>
  );
}
