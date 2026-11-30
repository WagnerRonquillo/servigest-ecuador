const solicitudService = require('../services/solicitud.service');

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('El identificador debe ser un entero positivo.');
    err.statusCode = 400;
    throw err;
  }
  return id;
}

async function index(req, res, next) {
  try {
    const result = await solicitudService.listarSolicitudes(req.query, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function show(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const data = await solicitudService.obtenerDetalleSolicitud(id, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function store(req, res, next) {
  try {
    const data = await solicitudService.crearSolicitud(req.body, req.user);
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

async function assign(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const data = await solicitudService.asignarTecnico(id, req.body, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const data = await solicitudService.cambiarEstadoSolicitud(id, req.body, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function history(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const data = await solicitudService.obtenerHistorial(id, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  index,
  show,
  store,
  assign,
  updateStatus,
  history,
};