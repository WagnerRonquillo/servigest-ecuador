const service = require('../services/notificacion.service');

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('El identificador de notificacion debe ser un entero positivo.');
    err.statusCode = 400;
    throw err;
  }
  return id;
}

async function index(req, res, next) {
  try {
    const result = await service.listarNotificaciones(req.query, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const result = await service.leerNotificacion(id, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    const result = await service.leerTodas(req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = { index, markRead, markAllRead };