import { parse } from 'cookie';
import { Server } from 'socket.io';
import { SESSION_COOKIE, findSession } from './sessions.js';

// Live updates. Each socket only hears about its own workspace.
export function createRealtime(server, { pool, config }) {
  const io = new Server(server, {
    allowRequest: (req, done) => {
      const { origin } = req.headers;
      done(null, !origin || origin === config.appUrl);
    },
  });
  io.use(async (socket, next) => {
    try {
      const cookies = parse(socket.request.headers.cookie ?? '');
      const session = await findSession(pool, cookies[SESSION_COOKIE]);
      if (!session) return next(new Error('unauthorized'));
      socket.join([`workspace:${session.workspace.id}`, `session:${session.sessionId}`]);
      next();
    } catch (err) {
      console.error('Live connection failed:', err.message);
      next(new Error('unavailable'));
    }
  });
  return {
    io,
    dashboardChanged: (workspaceId) => io.to(`workspace:${workspaceId}`).emit('dashboard:changed'),
    endSession: (sessionId) => io.in(`session:${sessionId}`).disconnectSockets(true),
  };
}
