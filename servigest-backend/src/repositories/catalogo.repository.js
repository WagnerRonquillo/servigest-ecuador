const { pool } = require('../config/db');

// --- CLIENTES ---
async function listClientes({ activo, buscar } = {}) {
  const conditions = [];
  const params = [];

  if (activo !== undefined && activo !== '') {
    conditions.push('c.activo = ?');
    params.push(Number(activo) ? 1 : 0);
  }
  if (buscar) {
    conditions.push('(c.razon_social LIKE ? OR c.ruc_cedula LIKE ? OR u.email LIKE ?)');
    const term = `%${String(buscar).trim()}%`;
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT c.id_cliente, c.id_usuario, c.razon_social, c.ruc_cedula,
            c.telefono, c.direccion_principal, c.activo,
            u.nombre_completo, u.email, u.activo AS usuario_activo
     FROM clientes c
     INNER JOIN usuarios u ON u.id_usuario = c.id_usuario
     ${where}
     ORDER BY c.id_cliente DESC`,
    params
  );
  return rows;
}

async function findClienteById(id, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT c.id_cliente, c.id_usuario, c.razon_social, c.ruc_cedula,
            c.telefono, c.direccion_principal, c.activo,
            u.nombre_completo, u.email
     FROM clientes c
     INNER JOIN usuarios u ON u.id_usuario = c.id_usuario
     WHERE c.id_cliente = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function countSolicitudesByCliente(idCliente, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT COUNT(*) AS total FROM solicitudes WHERE id_cliente = ?',
    [idCliente]
  );
  return Number(rows[0]?.total || 0);
}

// --- TECNICOS ---
async function listTecnicos({ activo, disponible, buscar } = {}) {
  const conditions = [];
  const params = [];

  if (activo !== undefined && activo !== '') {
    conditions.push('t.activo = ?');
    params.push(Number(activo) ? 1 : 0);
  }
  if (disponible !== undefined && disponible !== '') {
    conditions.push('t.disponible = ?');
    params.push(Number(disponible) ? 1 : 0);
  }
  if (buscar) {
    conditions.push('(t.codigo_empleado LIKE ? OR u.nombre_completo LIKE ? OR u.email LIKE ?)');
    const term = `%${String(buscar).trim()}%`;
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT t.id_tecnico, t.id_usuario, t.codigo_empleado, t.telefono,
            t.disponible, t.capacidad_maxima, t.activo,
            u.nombre_completo, u.email, u.activo AS usuario_activo
     FROM tecnicos t
     INNER JOIN usuarios u ON u.id_usuario = t.id_usuario
     ${where}
     ORDER BY t.id_tecnico DESC`,
    params
  );
  return rows;
}

async function findTecnicoById(id, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT t.id_tecnico, t.id_usuario, t.codigo_empleado, t.telefono,
            t.disponible, t.capacidad_maxima, t.activo,
            u.nombre_completo, u.email
     FROM tecnicos t
     INNER JOIN usuarios u ON u.id_usuario = t.id_usuario
     WHERE t.id_tecnico = ? LIMIT 1`,
    [id]
  );
  const tec = rows[0] || null;
  if (!tec) return null;

  const [esp] = await conn.execute(
    `SELECT e.id_especialidad, e.nombre
     FROM tecnico_especialidades te
     INNER JOIN especialidades e ON e.id_especialidad = te.id_especialidad
     WHERE te.id_tecnico = ?`,
    [id]
  );
  tec.especialidades = esp;
  return tec;
}

async function countReferenciasTecnico(idTecnico, conn = pool) {
  const [[sol]] = await conn.execute(
    'SELECT COUNT(*) AS total FROM solicitudes WHERE id_tecnico_actual = ?',
    [idTecnico]
  );
  const [[asig]] = await conn.execute(
    'SELECT COUNT(*) AS total FROM asignaciones WHERE id_tecnico = ?',
    [idTecnico]
  );
  return Number(sol?.total || 0) + Number(asig?.total || 0);
}

// --- ESPECIALIDADES ---
async function listEspecialidades({ activo } = {}) {
  const params = [];
  let where = '';
  if (activo !== undefined && activo !== '') {
    where = 'WHERE activo = ?';
    params.push(Number(activo) ? 1 : 0);
  }
  const [rows] = await pool.execute(
    `SELECT id_especialidad, nombre, descripcion, activo FROM especialidades ${where} ORDER BY nombre ASC`,
    params
  );
  return rows;
}

async function findEspecialidadById(id, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT id_especialidad, nombre, descripcion, activo FROM especialidades WHERE id_especialidad = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

async function countReferenciasEspecialidad(idEsp, conn = pool) {
  const [[cat]] = await conn.execute(
    'SELECT COUNT(*) AS total FROM categorias_servicio WHERE id_especialidad_requerida = ?',
    [idEsp]
  );
  const [[tecEsp]] = await conn.execute(
    'SELECT COUNT(*) AS total FROM tecnico_especialidades WHERE id_especialidad = ?',
    [idEsp]
  );
  return Number(cat?.total || 0) + Number(tecEsp?.total || 0);
}

// --- CATEGORIAS DE SERVICIO ---
async function listCategorias({ activo, id_especialidad } = {}) {
  const conditions = [];
  const params = [];

  if (activo !== undefined && activo !== '') {
    conditions.push('cs.activo = ?');
    params.push(Number(activo) ? 1 : 0);
  }
  if (id_especialidad) {
    conditions.push('cs.id_especialidad_requerida = ?');
    params.push(Number(id_especialidad));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT cs.id_categoria, cs.id_especialidad_requerida, e.nombre AS especialidad_requerida,
            cs.nombre, cs.descripcion, cs.activo
     FROM categorias_servicio cs
     INNER JOIN especialidades e ON e.id_especialidad = cs.id_especialidad_requerida
     ${where}
     ORDER BY cs.nombre ASC`,
    params
  );
  return rows;
}

async function findCategoriaById(id, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT id_categoria, id_especialidad_requerida, nombre, descripcion, activo FROM categorias_servicio WHERE id_categoria = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

async function countSolicitudesByCategoria(idCategoria, conn = pool) {
  const [rows] = await conn.execute(
    'SELECT COUNT(*) AS total FROM solicitudes WHERE id_categoria = ?',
    [idCategoria]
  );
  return Number(rows[0]?.total || 0);
}

// --- PARAMETROS SLA ---
async function listParametrosSla() {
  const [rows] = await pool.execute(
    `SELECT id_parametro, prioridad, horas_plazo_atencion, horas_alerta_vencimiento
     FROM parametros_sla
     ORDER BY FIELD(prioridad, 'critica', 'alta', 'media', 'baja')`
  );
  return rows;
}

async function findParametroSlaById(id, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT id_parametro, prioridad, horas_plazo_atencion, horas_alerta_vencimiento
     FROM parametros_sla WHERE id_parametro = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

module.exports = {
  listClientes,
  findClienteById,
  countSolicitudesByCliente,
  listTecnicos,
  findTecnicoById,
  countReferenciasTecnico,
  listEspecialidades,
  findEspecialidadById,
  countReferenciasEspecialidad,
  listCategorias,
  findCategoriaById,
  countSolicitudesByCategoria,
  listParametrosSla,
  findParametroSlaById,
};