const { pool } = require('../config/db');

function toDateOnly(value) {
  if (!value) return null;
  const str = String(value).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function buildFilters({ rol, idCliente, idTecnico, fechaDesde, fechaHasta, prioridad, estado, sede }) {
  const conditions = [];
  const params = [];

  if (rol === 'cliente') {
    conditions.push('s.id_cliente = ?');
    params.push(idCliente);
  } else if (rol === 'tecnico') {
    conditions.push('s.id_tecnico_actual = ?');
    params.push(idTecnico);
  }

  const desdeClean = toDateOnly(fechaDesde);
  if (desdeClean) {
    conditions.push('s.fecha_creacion >= ?');
    params.push(`${desdeClean} 00:00:00`);
  }

  const hastaClean = toDateOnly(fechaHasta);
  if (hastaClean) {
    conditions.push('s.fecha_creacion <= ?');
    params.push(`${hastaClean} 23:59:59`);
  }

  if (prioridad) {
    conditions.push('s.prioridad = ?');
    params.push(prioridad);
  }

  if (estado) {
    conditions.push('e.codigo = ?');
    params.push(estado);
  }

  if (sede) {
    conditions.push('s.sede LIKE ?');
    params.push(`%${sede}%`);
  }

  return {
    whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

async function getResumenPorEstado(filtros) {
  const { whereSql, params } = buildFilters(filtros);
  const joinFilterSql = whereSql ? whereSql.replace(/^WHERE\s+/, 'AND ') : '';

  const sql = `
    SELECT
      e.codigo,
      e.nombre,
      COUNT(s.id_solicitud) AS total
    FROM estados_solicitud e
    LEFT JOIN solicitudes s
      ON s.id_estado_actual = e.id_estado
      ${joinFilterSql}
    GROUP BY e.id_estado, e.codigo, e.nombre
    ORDER BY e.id_estado ASC
  `;
  const [rows] = await pool.execute(sql, params);
  return rows.map((r) => ({
    codigo: r.codigo,
    nombre: r.nombre,
    total: Number(r.total || 0),
  }));
}

async function getResumenPorPrioridad(filtros) {
  const { whereSql, params } = buildFilters(filtros);
  const sql = `
    SELECT
      s.prioridad,
      COUNT(*) AS total
    FROM solicitudes s
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    ${whereSql}
    GROUP BY s.prioridad
  `;
  const [rows] = await pool.execute(sql, params);
  return rows.map((r) => ({
    prioridad: r.prioridad,
    total: Number(r.total || 0),
  }));
}

async function getCargaTecnicos(filtros) {
  const conditions = ['t.activo = 1'];
  const params = [];

  if (filtros.rol === 'tecnico' && filtros.idTecnico) {
    conditions.push('t.id_tecnico = ?');
    params.push(filtros.idTecnico);
  }

  const sql = `
    SELECT
      t.id_tecnico,
      t.codigo_empleado,
      u.nombre_completo AS tecnico_nombre,
      t.disponible,
      t.capacidad_maxima,
      COUNT(s.id_solicitud) AS carga_activa,
      ROUND(
        CASE
          WHEN t.capacidad_maxima > 0 THEN (COUNT(s.id_solicitud) / t.capacidad_maxima) * 100
          ELSE 0
        END,
        1
      ) AS porcentaje_ocupacion
    FROM tecnicos t
    INNER JOIN usuarios u ON t.id_usuario = u.id_usuario
    LEFT JOIN solicitudes s ON s.id_tecnico_actual = t.id_tecnico
    LEFT JOIN estados_solicitud e
      ON s.id_estado_actual = e.id_estado
      AND e.codigo IN ('asignada', 'en_proceso', 'pendiente_informacion')
    WHERE ${conditions.join(' AND ')}
    GROUP BY t.id_tecnico, t.codigo_empleado, u.nombre_completo, t.disponible, t.capacidad_maxima
    ORDER BY carga_activa DESC, u.nombre_completo ASC
  `;
  const [rows] = await pool.execute(sql, params);
  return rows.map((r) => ({
    id_tecnico: r.id_tecnico,
    codigo_empleado: r.codigo_empleado,
    tecnico_nombre: r.tecnico_nombre,
    disponible: Boolean(r.disponible),
    capacidad_maxima: Number(r.capacidad_maxima || 0),
    carga_activa: Number(r.carga_activa || 0),
    porcentaje_ocupacion: Number(r.porcentaje_ocupacion || 0),
  }));
}

async function getMetricasSlaYTiempos(filtros) {
  const { whereSql, params } = buildFilters(filtros);

  const sql = `
    SELECT
      COUNT(*) AS total_solicitudes,
      SUM(CASE WHEN e.codigo IN ('resuelta', 'cerrada') THEN 1 ELSE 0 END) AS total_resueltas_o_cerradas,
      SUM(
        CASE
          WHEN e.codigo IN ('resuelta', 'cerrada')
           AND COALESCE(s.fecha_resolucion, s.fecha_cierre) <= s.fecha_limite_sla
          THEN 1
          ELSE 0
        END
      ) AS cumplidas_en_plazo,
      SUM(
        CASE
          WHEN e.codigo NOT IN ('cerrada', 'cancelada')
           AND s.fecha_limite_sla > NOW()
           AND TIMESTAMPDIFF(HOUR, NOW(), s.fecha_limite_sla) <= COALESCE(ps.horas_alerta_vencimiento, 3)
          THEN 1
          ELSE 0
        END
      ) AS proximas_a_vencer,
      SUM(
        CASE
          WHEN e.codigo NOT IN ('cerrada', 'cancelada')
           AND s.fecha_limite_sla < NOW()
          THEN 1
          ELSE 0
        END
      ) AS vencidas_activas,
      ROUND(
        AVG(
          CASE
            WHEN s.fecha_resolucion IS NOT NULL
            THEN TIMESTAMPDIFF(MINUTE, s.fecha_creacion, s.fecha_resolucion) / 60.0
            ELSE NULL
          END
        ),
        2
      ) AS promedio_horas_resolucion
    FROM solicitudes s
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    LEFT JOIN parametros_sla ps ON ps.prioridad = s.prioridad
    ${whereSql}
  `;

  const [rows] = await pool.execute(sql, params);
  const row = rows[0] || {};
  const totalEvaluadas = Number(row.total_resueltas_o_cerradas || 0);
  const cumplidas = Number(row.cumplidas_en_plazo || 0);

  return {
    total_solicitudes: Number(row.total_solicitudes || 0),
    total_resueltas_o_cerradas: totalEvaluadas,
    cumplidas_en_plazo: cumplidas,
    porcentaje_cumplimiento_sla:
      totalEvaluadas > 0 ? Number(((cumplidas / totalEvaluadas) * 100).toFixed(1)) : 100,
    proximas_a_vencer: Number(row.proximas_a_vencer || 0),
    vencidas_activas: Number(row.vencidas_activas || 0),
    promedio_horas_resolucion:
      row.promedio_horas_resolucion !== null && row.promedio_horas_resolucion !== undefined
        ? Number(row.promedio_horas_resolucion)
        : 0,
  };
}

async function getEvolucionTemporal(filtros) {
  const { whereSql, params } = buildFilters(filtros);
  const sql = `
    SELECT
      DATE(s.fecha_creacion) AS fecha,
      COUNT(*) AS total_registradas,
      SUM(CASE WHEN e.codigo IN ('resuelta', 'cerrada') THEN 1 ELSE 0 END) AS total_atendidas
    FROM solicitudes s
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    ${whereSql}
    GROUP BY DATE(s.fecha_creacion)
    ORDER BY fecha ASC
  `;
  const [rows] = await pool.execute(sql, params);
  return rows.map((r) => ({
    fecha: r.fecha,
    total_registradas: Number(r.total_registradas || 0),
    total_atendidas: Number(r.total_atendidas || 0),
  }));
}

module.exports = {
  getResumenPorEstado,
  getResumenPorPrioridad,
  getCargaTecnicos,
  getMetricasSlaYTiempos,
  getEvolucionTemporal,
};