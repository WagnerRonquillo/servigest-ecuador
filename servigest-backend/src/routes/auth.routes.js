const express = require('express');
const {
  loginController,
  logoutController,
  recuperarPasswordController,
  restablecerPasswordController,
} = require('../controllers/auth.controller');
const { verificarToken } = require('../middlewares/auth.middleware');

const router = express.Router();

function normalizarYValidarLogin(req, res, next) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email : body.correo;
  const password = typeof body.password === 'string' ? body.password : body.contrasena;

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ message: 'Debe enviar correo electronico y contrasena.' });
  }

  req.body = {
    ...body,
    email: email.trim().toLowerCase(),
    password,
  };
  return next();
}

router.post('/login', normalizarYValidarLogin, loginController);
router.post('/logout', verificarToken, logoutController);
router.post('/recuperar-password', recuperarPasswordController);
router.post('/restablecer-password', restablecerPasswordController);

module.exports = router;