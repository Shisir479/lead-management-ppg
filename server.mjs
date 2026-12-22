import { createServer } from 'node:http';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import { jwtVerify } from 'jose';

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function parseCookie(cookieHeader = '', name = 'crm_session') {
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    path: '/api/socketio',
    pingInterval: 25000,
    pingTimeout: 20000,
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL || `http://${hostname}:${port}`,
      credentials: true,
    },
  });

  // Authenticate every socket connection using the HTTP-only crm_session JWT
  io.use(async (socket, nextErr) => {
    try {
      const secret = process.env.JWT_SECRET;
      if (!secret || secret.length < 16) {
        return nextErr(new Error('Server auth misconfigured'));
      }
      const token = parseCookie(socket.handshake.headers.cookie, 'crm_session');
      if (!token) {
        return nextErr(new Error('Unauthorized'));
      }
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
      if (!payload.sub || !payload.role) {
        return nextErr(new Error('Invalid session'));
      }
      socket.data.userId = String(payload.sub);
      socket.data.role = String(payload.role);
      socket.data.orgId = payload.active_org_id ? String(payload.active_org_id) : null;
      nextErr();
    } catch {
      nextErr(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, orgId } = socket.data;
    socket.join(`user:${userId}`);
    if (orgId) {
      socket.join(`org:${orgId}`);
    }
  });

  globalThis.__io = io;

  httpServer.listen(port, () => {
    console.log(`> Ready on http://${hostname}:${port} (with Socket.IO at /api/socketio)`);
  });
});
