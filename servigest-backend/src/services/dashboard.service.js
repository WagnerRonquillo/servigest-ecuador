const repo = require('../repositories/dashboard.repository');

const PRIORIDADES_VALIDAS = ['baja', 'media', 'alta', 'critica'];

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeDate(value, fieldName) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw createHttpError(400, `El parametro ${fieldName} no tiene una fecha valida.`);
  }
  return trimmed;
}

async function obtenerIndicadores(query = {}, user) {
  if (user.rol === 'cliente' && !user.id_cliente) {
    throw createHttpError(403, 'Perfil de cliente no asociado.');
  }

  if (user.rol === 'tecnico' && !user.id_tecnico) {
    throw createHttpError(403, 'Perfil de tecnico no asociado.');
  }

  const fechaDesde = normalizeDate(query.fecha_desde, 'fecha_desde');
  const fechaHasta = normalizeDate(query.fecha_hasta, 'fecha_hasta');

  if (fechaDesde && fechaHasta && new Date(fechaDesde) > new Date(fechaHasta)) {
    throw createHttpError(400, 'fecha_desde no puede ser mayor que fecha_hasta.');
  }

  const prioridad = query.prioridad ? String(query.prioridad).trim().toLowerCase() : null;
  if (prioridad && !PRIORIDADES_VALIDAS.includes(prioridad)) {
    throw createHttpError(400, 'Prioridad de filtro no valida.');
  }

  const estado = query.estado ? String(query.estado).trim().toLowerCase() : null;
  const sede = query.sede ? String(query.sede).trim() : null;

  const filtros = {
    rol: user.rol,
    idCliente: user.rol === 'cliente' ? user.id_cliente : null,
    idTecnico: user.rol === 'tecnico' ? user.id_tecnico : null,
    fechaDesde,
    fechaHasta,
    prioridad,
    estado,
    sede,
  };

  const [
    resumenSla,
    porEstado,
    porPrioridad,
    cargaTecnicos,
    evolucionTemporal,
  ] = await Promise.all([
    repo.getMetricasSlaYTiempos(filtros),
    repo.getResumenPorEstado(filtros),
    repo.getResumenPorPrioridad(filtros),
    user.rol === 'cliente' ? Promise.resolve([]) : repo.getCargaTecnicos(filtros),
    repo.getEvolucionTemporal(filtros),
  ]);

  return {
    filtros_aplicados: {
      rol_alcance: user.rol,
      fecha_desde: filtros.fechaDesde,
      fecha_hasta: filtros.fechaHasta,
      prioridad: filtros.prioridad,
      estado: filtros.estado,
      sede: filtros.sede,
    },
    resumen: resumenSla,
    por_estado: porEstado,
    por_prioridad: porPrioridad,
    carga_por_tecnico: cargaTecnicos,
    evolucion_temporal: evolucionTemporal,
  };
}

module.exports = { obtenerIndicadores };