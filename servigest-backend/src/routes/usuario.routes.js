const express = require('express');
const ctrl = require('../controllers/usuario.controller');
const { verificarToken, autorizarRoles } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(verificarToken);

router.get('/perfil', ctrl.miPerfil);
router.patch('/perfil', ctrl.actualizarMiPerfil);
router.get('/roles', autorizarRoles('administrador', 'coordinador'), ctrl.roles);

router.get('/', autorizarRoles('administrador', 'coordinador'), ctrl.index);
router.get('/:id', autorizarRoles('administrador', 'coordinador'), ctrl.show);
router.post('/', autorizarRoles('administrador'), ctrl.store);
router.patch('/:id', autorizarRoles('administrador'), ctrl.update);
router.patch('/:id/reset-password', autorizarRoles('administrador'), ctrl.resetPassword);

module.exports = router;