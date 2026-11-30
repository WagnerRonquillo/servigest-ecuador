const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let ioInstance = null;

function resolveCorsOrigin() {
  if (!process.env.FRONTEND_URL || process.env.FRONTEND_URL.trim() === '*') {
    return '*';
  }
  const origins = process.env.FRONTEND_URL
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : '*';
}

function extractToken(socket) {
  if (socket.handshake.auth?.token) {
    return String(socket.handshake.auth.token).trim();
  }
  const authHeader = socket.handshake.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: resolveCorsOrigin(),
      methods: ['GET', 'POST'],
    },
  });

  ioInstance.use((socket, next) => {
    if (!process.env.JWT_SECRET) {
      return next(new Error('Error de configuracion: JWT_SECRET no definido.'));
    }

    const token = extractToken(socket);
    if (!token) {
      return next(new Error('Token de autenticacion requerido para WebSocket.'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = {
        ...decoded,
        rol: decoded?.rol ? String(decoded.rol).toLowerCase() : decoded?.rol,
      };
      return next();
    } catch (err) {
      return next(new Error('Token invalido o expirado en WebSocket.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userRoom = `user:${socket.user.id_usuario}`;
    socket.join(userRoom);

    if (socket.user.rol === 'coordinador' || socket.user.rol === 'administrador') {
      socket.join('operaciones');
    }

    socket.on('disconnect', () => {
      socket.leave(userRoom);
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitNotificacionUsuario(idUsuario, payload) {
  if (!ioInstance || !idUsuario) return;
  ioInstance.to(`user:${idUsuario}`).emit('notificacion:nueva', payload);
}

function emitEventoOperativo(evento, payload) {
  if (!ioInstance || !evento) return;
  ioInstance.to('operaciones').emit(evento, payload);
}

module.exports = {
  initSocket,
  getIO,
  emitNotificacionUsuario,
  emitEventoOperativo,
};