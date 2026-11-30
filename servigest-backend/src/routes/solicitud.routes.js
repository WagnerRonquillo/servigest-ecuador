const express = require('express');
const ctrl = require('../controllers/solicitud.controller');
const { verificarToken, autorizarRoles } = require('../middlewares/auth.middleware');

const router = express.Router();

function validarIdParam(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'El identificador de solicitud debe ser un entero positivo.' });
  }
  req.params.id = id;
  return next();
}

router.use(verificarToken);

router.get('/', ctrl.index);
router.post('/', autorizarRoles('cliente', 'coordinador', 'administrador'), ctrl.store);
router.get('/:id', validarIdParam, ctrl.show);
router.post('/:id/asignaciones', validarIdParam, autorizarRoles('coordinador', 'administrador'), ctrl.assign);
router.patch('/:id/estado', validarIdParam, ctrl.updateStatus);
router.get('/:id/historial', validarIdParam, ctrl.history);

module.exports = router;