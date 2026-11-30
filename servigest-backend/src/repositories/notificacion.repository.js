const { pool } = require('../config/db');

async function findByUsuario(idUsuario, soloNoLeidas = false, limit = 20) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const whereLeida = soloNoLeidas ? 'AND n.leida = 0' : '';

  const sql = `
    SELECT
      n.id_notificacion,
      n.id_usuario_destino,
      n.id_solicitud,
      s.codigo_ticket,
      n.tipo_evento,
      n.mensaje,
      n.leida,
      n.fecha_creacion
    FROM notificaciones n
    LEFT JOIN solicitudes s ON n.id_solicitud = s.id_solicitud
    WHERE n.id_usuario_destino = ?
      ${whereLeida}
    ORDER BY n.fecha_creacion DESC, n.id_notificacion DESC
    LIMIT ${safeLimit}
  `;

  const [rows] = await pool.execute(sql, [idUsuario]);
  return rows;
}

async function contarNoLeidas(idUsuario) {
  const [rows] = await pool.execute(
    'SELECT COUNT(*) AS total FROM notificaciones WHERE id_usuario_destino = ? AND leida = 0',
    [idUsuario]
  );
  return rows[0].total;
}

async function marcarComoLeida(idNotificacion, idUsuario) {
  const [res] = await pool.execute(
    'UPDATE notificaciones SET leida = 1 WHERE id_notificacion = ? AND id_usuario_destino = ?',
    [idNotificacion, idUsuario]
  );
  return res.affectedRows > 0;
}

async function marcarTodasComoLeidas(idUsuario) {
  const [res] = await pool.execute(
    'UPDATE notificaciones SET leida = 1 WHERE id_usuario_destino = ? AND leida = 0',
    [idUsuario]
  );
  return res.affectedRows;
}

async function findById(idNotificacion) {
  const sql = `
    SELECT
      n.id_notificacion,
      n.id_usuario_destino,
      n.id_solicitud,
      s.codigo_ticket,
      n.tipo_evento,
      n.mensaje,
      n.leida,
      n.fecha_creacion
    FROM notificaciones n
    LEFT JOIN solicitudes s ON n.id_solicitud = s.id_solicitud
    WHERE n.id_notificacion = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(sql, [idNotificacion]);
  return rows[0] || null;
}

module.exports = {
  findByUsuario,
  contarNoLeidas,
  marcarComoLeida,
  marcarTodasComoLeidas,
  findById,
};
