const repo = require('../repositories/notificacion.repository');
const { emitNotificacionUsuario } = require('../config/socket');

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw createHttpError(400, 'El identificador de notificacion debe ser un entero positivo.');
  }
  return id;
}

function normalizeLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === '') {
    return 20;
  }
  const parsed = Number.parseInt(rawLimit, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return 20;
  }
  return Math.min(parsed, 100);
}

async function listarNotificaciones(query = {}, user) {
  const soloNoLeidas = query.solo_no_leidas === 'true' || query.solo_no_leidas === '1';
  const safeLimit = normalizeLimit(query.limit);

  const [items, noLeidas] = await Promise.all([
    repo.findByUsuario(user.id_usuario, soloNoLeidas, safeLimit),
    repo.contarNoLeidas(user.id_usuario),
  ]);

  return {
    data: items,
    no_leidas: noLeidas,
  };
}

async function leerNotificacion(idNotificacion, user) {
  const id = parsePositiveId(idNotificacion);
  const updated = await repo.marcarComoLeida(id, user.id_usuario);
  if (!updated) {
    throw createHttpError(404, 'Notificacion no encontrada para este usuario.');
  }
  const noLeidas = await repo.contarNoLeidas(user.id_usuario);
  return { id_notificacion: id, leida: 1, no_leidas: noLeidas };
}

async function leerTodas(user) {
  const actualizadas = await repo.marcarTodasComoLeidas(user.id_usuario);
  return { actualizadas, no_leidas: 0 };
}

async function notificarDesdeBD(idNotificacion) {
  if (!idNotificacion) return;
  const noti = await repo.findById(idNotificacion);
  if (noti) {
    emitNotificacionUsuario(noti.id_usuario_destino, noti);
  }
}

module.exports = {
  listarNotificaciones,
  leerNotificacion,
  leerTodas,
  notificarDesdeBD,
};