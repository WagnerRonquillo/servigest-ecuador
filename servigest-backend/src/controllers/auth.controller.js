const authService = require('../services/auth.service');

function extraerBearerToken(req) {
  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

async function loginController(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const result = await authService.login(email, password);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function logoutController(req, res, next) {
  try {
    const token = extraerBearerToken(req);
    const result = await authService.logout(token, req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function recuperarPasswordController(req, res, next) {
  try {
    const { email, correo } = req.body || {};
    const rawEmail = typeof email === 'string' ? email : correo;
    if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
      return res.status(400).json({ message: 'Debe enviar un correo electronico valido.' });
    }

    const result = await authService.solicitarRecuperacionPassword(rawEmail.trim().toLowerCase());
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function restablecerPasswordController(req, res, next) {
  try {
    const { token, nueva_password, nuevaPassword } = req.body || {};
    const claveNueva = typeof nueva_password === 'string' ? nueva_password : nuevaPassword;

    if (typeof token !== 'string' || !token.trim() || typeof claveNueva !== 'string' || claveNueva.length < 8) {
      return res.status(400).json({
        message: 'Debe enviar un token valido y una nueva contrasena de al menos 8 caracteres.',
      });
    }

    const result = await authService.restablecerPassword(token.trim(), claveNueva);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  loginController,
  logoutController,
  recuperarPasswordController,
  restablecerPasswordController,
};