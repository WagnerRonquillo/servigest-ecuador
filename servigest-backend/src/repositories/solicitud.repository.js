const { pool } = require('../config/db');

async function findAllFiltered({ rol, idCliente, idTecnico, estado, prioridad, buscar, page = 1, limit = 10 }) {
  const conditions = [];
  const params = [];

  if (rol === 'cliente') {
    conditions.push('s.id_cliente = ?');
    params.push(idCliente);
  } else if (rol === 'tecnico') {
    conditions.push('s.id_tecnico_actual = ?');
    params.push(idTecnico);
  }

  if (estado) {
    conditions.push('e.codigo = ?');
    params.push(estado);
  }

  if (prioridad) {
    conditions.push('s.prioridad = ?');
    params.push(prioridad);
  }

  if (buscar) {
    conditions.push('(s.codigo_ticket LIKE ? OR s.descripcion LIKE ? OR s.sede LIKE ? OR s.equipo_afectado LIKE ?)');
    const term = `%${buscar}%`;
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safePage = Math.max(1, Math.trunc(Number(page) || 1));
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(Number(limit) || 10)));
  const safeOffset = (safePage - 1) * safeLimit;

  const countSql = `
    SELECT COUNT(*) AS total
    FROM solicitudes s
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    ${whereClause}
  `;
  const [countRows] = await pool.execute(countSql, params);
  const total = countRows[0].total;

  const dataSql = `
    SELECT
      s.id_solicitud,
      s.codigo_ticket,
      s.prioridad,
      s.descripcion,
      s.sede,
      s.equipo_afectado,
      s.adjunto_url,
      s.resolucion_documentada,
      s.fecha_creacion,
      s.fecha_limite_sla,
      s.fecha_resolucion,
      s.fecha_cierre,
      c.id_cliente,
      c.razon_social AS cliente_nombre,
      cat.id_categoria,
      cat.nombre AS categoria_nombre,
      e.id_estado,
      e.codigo AS estado_codigo,
      e.nombre AS estado_nombre,
      t.id_tecnico,
      t.id_usuario AS tecnico_id_usuario,
      t.codigo_empleado AS tecnico_codigo,
      u_tec.nombre_completo AS tecnico_nombre
    FROM solicitudes s
    INNER JOIN clientes c ON s.id_cliente = c.id_cliente
    INNER JOIN categorias_servicio cat ON s.id_categoria = cat.id_categoria
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    LEFT JOIN tecnicos t ON s.id_tecnico_actual = t.id_tecnico
    LEFT JOIN usuarios u_tec ON t.id_usuario = u_tec.id_usuario
    ${whereClause}
    ORDER BY s.fecha_creacion DESC
    LIMIT ${safeLimit} OFFSET ${safeOffset}
  `;

  const [rows] = await pool.execute(dataSql, params);

  return {
    data: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

async function findById(idSolicitud) {
  const sql = `
    SELECT
      s.*,
      c.id_usuario AS cliente_id_usuario,
      c.razon_social AS cliente_nombre,
      cat.nombre AS categoria_nombre,
      cat.id_especialidad_requerida,
      e.codigo AS estado_codigo,
      e.nombre AS estado_nombre,
      e.es_final,
      t.id_usuario AS tecnico_id_usuario,
      t.codigo_empleado AS tecnico_codigo,
      u_tec.nombre_completo AS tecnico_nombre
    FROM solicitudes s
    INNER JOIN clientes c ON s.id_cliente = c.id_cliente
    INNER JOIN categorias_servicio cat ON s.id_categoria = cat.id_categoria
    INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
    LEFT JOIN tecnicos t ON s.id_tecnico_actual = t.id_tecnico
    LEFT JOIN usuarios u_tec ON t.id_usuario = u_tec.id_usuario
    WHERE s.id_solicitud = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(sql, [idSolicitud]);
  return rows[0] || null;
}

async function getEstadoByCodigo(codigo, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT id_estado, codigo, nombre, es_final FROM estados_solicitud WHERE codigo = ? LIMIT 1',
    [codigo]
  );
  return rows[0] || null;
}

async function getSlaByPrioridad(prioridad, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT horas_plazo_atencion, horas_alerta_vencimiento FROM parametros_sla WHERE prioridad = ? LIMIT 1',
    [prioridad]
  );
  return rows[0] || null;
}

async function getCategoriaConEspecialidad(idCategoria, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT id_categoria, id_especialidad_requerida, activo FROM categorias_servicio WHERE id_categoria = ? LIMIT 1',
    [idCategoria]
  );
  return rows[0] || null;
}

async function getClienteById(idCliente, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT id_cliente, id_usuario, razon_social, activo FROM clientes WHERE id_cliente = ? LIMIT 1',
    [idCliente]
  );
  return rows[0] || null;
}

async function getTecnicoElegible(idTecnico, idEspecialidadRequerida, conn = pool) {
  const sql = `
    SELECT
      t.id_tecnico,
      t.id_usuario,
      t.disponible,
      t.capacidad_maxima,
      t.activo,
      u.nombre_completo,
      CASE WHEN te.id_especialidad IS NULL THEN 0 ELSE 1 END AS tiene_especialidad,
      (
        SELECT COUNT(*)
        FROM solicitudes s
        INNER JOIN estados_solicitud e ON s.id_estado_actual = e.id_estado
        WHERE s.id_tecnico_actual = t.id_tecnico
          AND e.codigo IN ('asignada', 'en_proceso', 'pendiente_informacion')
      ) AS carga_actual
    FROM tecnicos t
    INNER JOIN usuarios u ON t.id_usuario = u.id_usuario
    LEFT JOIN tecnico_especialidades te
      ON te.id_tecnico = t.id_tecnico AND te.id_especialidad = ?
    WHERE t.id_tecnico = ?
    LIMIT 1
  `;
  const [rows] = await conn.execute(sql, [idEspecialidadRequerida, idTecnico]);
  return rows[0] || null;
}

async function insertHistorial({
  idSolicitud,
  idUsuarioResponsable,
  idEstadoAnterior,
  idEstadoNuevo,
  observacion,
}, conn = pool) {
  const sql = `
    INSERT INTO historial_solicitudes
      (id_solicitud, id_usuario_responsable, id_estado_anterior, id_estado_nuevo, observacion)
    VALUES (?, ?, ?, ?, ?)
  `;
  await conn.execute(sql, [
    idSolicitud,
    idUsuarioResponsable,
    idEstadoAnterior,
    idEstadoNuevo,
    observacion,
  ]);
}

async function insertNotificacion({
  idUsuarioDestino,
  idSolicitud,
  tipoEvento,
  mensaje,
}, conn = pool) {
  const sql = `
    INSERT INTO notificaciones (id_usuario_destino, id_solicitud, tipo_evento, mensaje)
    VALUES (?, ?, ?, ?)
  `;
  const [res] = await conn.execute(sql, [idUsuarioDestino, idSolicitud, tipoEvento, mensaje]);
  return res.insertId;
}

async function findHistorialBySolicitud(idSolicitud) {
  const sql = `
    SELECT
      h.id_historial,
      h.id_solicitud,
      h.observacion,
      h.fecha_cambio,
      ea.codigo AS estado_anterior_codigo,
      ea.nombre AS estado_anterior_nombre,
      en.codigo AS estado_nuevo_codigo,
      en.nombre AS estado_nuevo_nombre,
      u.id_usuario,
      u.nombre_completo AS responsable_nombre,
      r.nombre AS responsable_rol
    FROM historial_solicitudes h
    LEFT JOIN estados_solicitud ea ON h.id_estado_anterior = ea.id_estado
    INNER JOIN estados_solicitud en ON h.id_estado_nuevo = en.id_estado
    INNER JOIN usuarios u ON h.id_usuario_responsable = u.id_usuario
    INNER JOIN roles r ON u.id_rol = r.id_rol
    WHERE h.id_solicitud = ?
    ORDER BY h.fecha_cambio ASC, h.id_historial ASC
  `;
  const [rows] = await pool.execute(sql, [idSolicitud]);
  return rows;
}

module.exports = {
  pool,
  findAllFiltered,
  findById,
  getEstadoByCodigo,
  getSlaByPrioridad,
  getCategoriaConEspecialidad,
  getClienteById,
  getTecnicoElegible,
  insertHistorial,
  insertNotificacion,
  findHistorialBySolicitud,
};