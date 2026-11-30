const express = require('express');
const ctrl = require('../controllers/catalogo.controller');
const { verificarToken, autorizarRoles } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(verificarToken);

// Clientes (coordinador y administrador consultan/editan; administrador elimina)
router.get('/clientes', autorizarRoles('administrador', 'coordinador'), ctrl.listarClientes);
router.get('/clientes/:id', autorizarRoles('administrador', 'coordinador'), ctrl.verCliente);
router.patch('/clientes/:id', autorizarRoles('administrador', 'coordinador'), ctrl.editarCliente);
router.delete('/clientes/:id', autorizarRoles('administrador'), ctrl.borrarCliente);

// Tecnicos
router.get('/tecnicos', autorizarRoles('administrador', 'coordinador'), ctrl.listarTecnicos);
router.get('/tecnicos/:id', autorizarRoles('administrador', 'coordinador'), ctrl.verTecnico);
router.patch('/tecnicos/:id', autorizarRoles('administrador', 'coordinador'), ctrl.editarTecnico);
router.delete('/tecnicos/:id', autorizarRoles('administrador'), ctrl.borrarTecnico);

// Especialidades (cualquier autenticado puede consultar para formularios; admin gestiona)
router.get('/especialidades', ctrl.listarEspecialidades);
router.post('/especialidades', autorizarRoles('administrador'), ctrl.crearEspecialidad);
router.patch('/especialidades/:id', autorizarRoles('administrador'), ctrl.editarEspecialidad);
router.delete('/especialidades/:id', autorizarRoles('administrador'), ctrl.borrarEspecialidad);

// Categorias de servicio
router.get('/categorias', ctrl.listarCategorias);
router.post('/categorias', autorizarRoles('administrador'), ctrl.crearCategoria);
router.patch('/categorias/:id', autorizarRoles('administrador'), ctrl.editarCategoria);
router.delete('/categorias/:id', autorizarRoles('administrador'), ctrl.borrarCategoria);

// Parametros SLA
router.get('/parametros-sla', autorizarRoles('administrador', 'coordinador'), ctrl.listarParametrosSla);
router.patch('/parametros-sla/:id', autorizarRoles('administrador'), ctrl.editarParametroSla);

module.exports = router;