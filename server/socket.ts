import { Server as SocketIOServer } from 'socket.io';
import { verifyAuthToken, parseCookieHeader, SESSION_COOKIE_NAME } from './middleware/auth.ts';
import { getDb } from './config/database.ts';

let ioInstance: SocketIOServer | null = null;

export function attachSocketServer(io: SocketIOServer) {
  ioInstance = io;

  io.use((socket, next) => {
    // Allow public waiting-room display room only (non-PII queue tokens) OR authenticated sockets
    const authToken = socket.handshake.auth?.token;
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const token = typeof authToken === 'string' && authToken ? authToken : cookies[SESSION_COOKIE_NAME];

    if (token) {
      const payload = verifyAuthToken(token);
      if (payload) {
        socket.data.user = payload;
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { userId: string; role: string } | undefined;

    // Authenticated user joins their private notification room
    if (user) {
      socket.join(`user:${user.userId}`);
      if (user.role === 'RECEPTIONIST' || user.role === 'ADMIN') {
        socket.join('role:staff');
      }
      if (user.role === 'DOCTOR') {
        const db = getDb();
        const doc = db.doctors.find((d) => d.userId === user.userId);
        if (doc) socket.join(`doctor:${doc.id}`);
      }
    }

    // Public waiting-room display room (receives only non-sensitive token numbers)
    socket.on('join:display', () => {
      socket.join('display:public');
    });

    // Doctor-specific queue room (for authenticated staff/doctor/patient tracking that doctor)
    socket.on('join:doctorQueue', (doctorId: unknown) => {
      if (typeof doctorId !== 'string' || !doctorId) return;
      if (!user) return;
      socket.join(`queue:${doctorId}`);
    });
  });
}

export function emitClinicEvent(event: string, payload: unknown, rooms?: string[]) {
  if (!ioInstance) return;
  if (rooms && rooms.length > 0) {
    rooms.forEach((room) => ioInstance!.to(room).emit(event, payload));
  } else {
    ioInstance.emit(event, payload);
  }
}
