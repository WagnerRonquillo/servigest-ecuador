const express = require('express');
const { indicadores } = require('../controllers/dashboard.controller');
const { verificarToken } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(verificarToken);
router.get('/indicadores', indicadores);

module.exports = router;