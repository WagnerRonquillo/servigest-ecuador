const service = require('../services/dashboard.service');

async function indicadores(req, res, next) {
  try {
    const data = await service.obtenerIndicadores(req.query, req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = { indicadores };