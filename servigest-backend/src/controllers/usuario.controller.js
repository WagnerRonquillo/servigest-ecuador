const usuarioService = require('../services/usuario.service');

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('El identificador debe ser un entero positivo.');
    err.statusCode = 400;
    throw err;
  }
  return id;
}

async function miPerfil(req, res, next) {
  try {
    const data = await usuarioService.obtenerMiPerfil(req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function actualizarMiPerfil(req, res, next) {
  try {
    const data = await usuarioService.actualizarMiPerfil(req.body || {}, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function index(req, res, next) {
  try {
    const data = await usuarioService.listarUsuarios(req.query);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function roles(req, res, next) {
  try {
    const data = await usuarioService.listarRoles();
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function show(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await usuarioService.obtenerUsuarioPorId(id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function store(req, res, next) {
  try {
    const data = await usuarioService.crearUsuario(req.body);
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await usuarioService.actualizarUsuario(id, req.body || {});
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const nuevaPassword = req.body?.nueva_password || req.body?.nuevaPassword;
    const data = await usuarioService.resetPasswordAdmin(id, nuevaPassword);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  miPerfil,
  actualizarMiPerfil,
  index,
  roles,
  show,
  store,
  update,
  resetPassword,
};