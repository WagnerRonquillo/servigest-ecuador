const service = require('../services/catalogo.service');

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('El identificador debe ser un entero positivo.');
    err.statusCode = 400;
    throw err;
  }
  return id;
}

const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (err) {
    next(err);
  }
};

// Clientes
const listarClientes = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerClientes(req.query));
});
const verCliente = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerCliente(parseId(req.params.id)));
});
const editarCliente = wrap(async (req, res) => {
  res.status(200).json(await service.actualizarCliente(parseId(req.params.id), req.body || {}));
});
const borrarCliente = wrap(async (req, res) => {
  res.status(200).json(await service.eliminarCliente(parseId(req.params.id)));
});

// Tecnicos
const listarTecnicos = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerTecnicos(req.query));
});
const verTecnico = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerTecnico(parseId(req.params.id)));
});
const editarTecnico = wrap(async (req, res) => {
  res.status(200).json(await service.actualizarTecnico(parseId(req.params.id), req.body || {}));
});
const borrarTecnico = wrap(async (req, res) => {
  res.status(200).json(await service.eliminarTecnico(parseId(req.params.id)));
});

// Especialidades
const listarEspecialidades = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerEspecialidades(req.query));
});
const crearEspecialidad = wrap(async (req, res) => {
  res.status(201).json(await service.crearEspecialidad(req.body || {}));
});
const editarEspecialidad = wrap(async (req, res) => {
  res.status(200).json(await service.actualizarEspecialidad(parseId(req.params.id), req.body || {}));
});
const borrarEspecialidad = wrap(async (req, res) => {
  res.status(200).json(await service.eliminarEspecialidad(parseId(req.params.id)));
});

// Categorias
const listarCategorias = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerCategorias(req.query));
});
const crearCategoria = wrap(async (req, res) => {
  res.status(201).json(await service.crearCategoria(req.body || {}));
});
const editarCategoria = wrap(async (req, res) => {
  res.status(200).json(await service.actualizarCategoria(parseId(req.params.id), req.body || {}));
});
const borrarCategoria = wrap(async (req, res) => {
  res.status(200).json(await service.eliminarCategoria(parseId(req.params.id)));
});

// SLA
const listarParametrosSla = wrap(async (req, res) => {
  res.status(200).json(await service.obtenerParametrosSla());
});
const editarParametroSla = wrap(async (req, res) => {
  res.status(200).json(await service.actualizarParametroSla(parseId(req.params.id), req.body || {}));
});

module.exports = {
  listarClientes,
  verCliente,
  editarCliente,
  borrarCliente,
  listarTecnicos,
  verTecnico,
  editarTecnico,
  borrarTecnico,
  listarEspecialidades,
  crearEspecialidad,
  editarEspecialidad,
  borrarEspecialidad,
  listarCategorias,
  crearCategoria,
  editarCategoria,
  borrarCategoria,
  listarParametrosSla,
  editarParametroSla,
};