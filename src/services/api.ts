import axios from 'axios';
import { io, Socket } from 'socket.io-client';

// In-memory session token (never persisted to localStorage)
let authToken: string | null = null;
let socket: Socket | null = null;

export function setInMemoryToken(token: string | null) {
  authToken = token;
  if (socket) {
    socket.auth = { token };
    socket.disconnect();
    socket.connect();
  }
}

export function getInMemoryToken(): string | null {
  return authToken;
}

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

export function getClinicSocket(): Socket {
  if (!socket) {
    socket = io({
      withCredentials: true,
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const serverMsg = (err.response?.data as { error?: string } | undefined)?.error;
    if (serverMsg) return serverMsg;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export function formatShortDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return '—';
  const d = isoOrYmd.length === 10 ? new Date(`${isoOrYmd}T00:00:00`) : new Date(isoOrYmd);
  if (Number.isNaN(d.getTime())) return isoOrYmd;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeAgo(iso?: string): string {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  return formatShortDate(iso);
}

export function getTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
