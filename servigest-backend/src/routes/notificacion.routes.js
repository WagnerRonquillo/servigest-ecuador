const express = require('express');
const ctrl = require('../controllers/notificacion.controller');
const { verificarToken } = require('../middlewares/auth.middleware');

const router = express.Router();

function validarIdParam(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'El identificador debe ser un entero positivo.' });
  }
  return next();
}

router.use(verificarToken);
router.get('/', ctrl.index);
router.patch('/leer-todas', ctrl.markAllRead);
router.patch('/:id/leer', validarIdParam, ctrl.markRead);

module.exports = router;