const { pool } = require('../config/db');

async function findByEmailWithProfile(email) {
  const sql = `
    SELECT
      u.id_usuario,
      u.nombre_completo,
      u.email,
      u.password_hash,
      u.activo,
      r.id_rol,
      r.nombre AS rol,
      c.id_cliente,
      t.id_tecnico
    FROM usuarios u
    INNER JOIN roles r ON u.id_rol = r.id_rol
    LEFT JOIN clientes c ON c.id_usuario = u.id_usuario
    LEFT JOIN tecnicos t ON t.id_usuario = u.id_usuario
    WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(?))
    LIMIT 1
  `;

  const [rows] = await pool.execute(sql, [email]);
  return rows[0] || null;
}

async function findByIdWithProfile(idUsuario, conn = pool) {
  const sql = `
    SELECT
      u.id_usuario,
      u.id_rol,
      r.nombre AS rol,
      u.nombre_completo,
      u.email,
      u.activo,
      u.creado_en,
      c.id_cliente,
      c.razon_social,
      c.ruc_cedula,
      c.telefono AS telefono_cliente,
      c.direccion_principal,
      c.activo AS cliente_activo,
      t.id_tecnico,
      t.codigo_empleado,
      t.telefono AS telefono_tecnico,
      t.disponible,
      t.capacidad_maxima,
      t.activo AS tecnico_activo
    FROM usuarios u
    INNER JOIN roles r ON u.id_rol = r.id_rol
    LEFT JOIN clientes c ON c.id_usuario = u.id_usuario
    LEFT JOIN tecnicos t ON t.id_usuario = u.id_usuario
    WHERE u.id_usuario = ?
    LIMIT 1
  `;

  const [rows] = await conn.execute(sql, [idUsuario]);
  const user = rows[0] || null;
  if (!user) return null;

  if (user.id_tecnico) {
    const [espRows] = await conn.execute(
      `SELECT e.id_especialidad, e.nombre
       FROM tecnico_especialidades te
       INNER JOIN especialidades e ON e.id_especialidad = te.id_especialidad
       WHERE te.id_tecnico = ?
       ORDER BY e.nombre ASC`,
      [user.id_tecnico]
    );
    user.especialidades = espRows;
  } else {
    user.especialidades = [];
  }

  return user;
}

async function listUsers({ rol, activo, buscar }) {
  const conditions = [];
  const params = [];

  if (rol) {
    conditions.push('LOWER(r.nombre) = ?');
    params.push(String(rol).trim().toLowerCase());
  }

  if (activo !== undefined && activo !== '') {
    conditions.push('u.activo = ?');
    params.push(Number(activo) ? 1 : 0);
  }

  if (buscar) {
    conditions.push('(u.nombre_completo LIKE ? OR u.email LIKE ? OR c.razon_social LIKE ? OR t.codigo_empleado LIKE ?)');
    const term = `%${String(buscar).trim()}%`;
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      u.id_usuario,
      u.id_rol,
      r.nombre AS rol,
      u.nombre_completo,
      u.email,
      u.activo,
      u.creado_en,
      c.id_cliente,
      c.razon_social,
      c.ruc_cedula,
      t.id_tecnico,
      t.codigo_empleado,
      t.disponible,
      t.capacidad_maxima
    FROM usuarios u
    INNER JOIN roles r ON u.id_rol = r.id_rol
    LEFT JOIN clientes c ON c.id_usuario = u.id_usuario
    LEFT JOIN tecnicos t ON t.id_usuario = u.id_usuario
    ${whereClause}
    ORDER BY u.id_usuario DESC
  `;

  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function listRoles() {
  const [rows] = await pool.execute('SELECT id_rol, nombre, descripcion FROM roles ORDER BY id_rol ASC');
  return rows;
}

async function findRoleById(idRol, conn = pool) {
  const [rows] = await conn.execute('SELECT id_rol, nombre, descripcion FROM roles WHERE id_rol = ? LIMIT 1', [idRol]);
  return rows[0] || null;
}

module.exports = {
  findByEmailWithProfile,
  findByIdWithProfile,
  listUsers,
  listRoles,
  findRoleById,
};