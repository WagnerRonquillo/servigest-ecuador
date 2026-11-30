const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const usuarioRepository = require('../repositories/usuario.repository');

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function handleDuplicateError(err) {
  if (err && err.code === 'ER_DUP_ENTRY') {
    throw createHttpError(409, 'Ya existe un registro con ese correo, RUC/cedula o codigo de empleado.');
  }
  throw err;
}

async function obtenerMiPerfil(authUser) {
  const perfil = await usuarioRepository.findByIdWithProfile(authUser.id_usuario);
  if (!perfil) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  return perfil;
}

async function actualizarMiPerfil(payload, authUser) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const actual = await usuarioRepository.findByIdWithProfile(authUser.id_usuario, conn);
    if (!actual) {
      throw createHttpError(404, 'Usuario no encontrado.');
    }

    const nombreCompleto =
      typeof payload.nombre_completo === 'string' && payload.nombre_completo.trim()
        ? payload.nombre_completo.trim()
        : actual.nombre_completo;

    const email =
      typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim().toLowerCase()
        : actual.email;

    await conn.execute(
      'UPDATE usuarios SET nombre_completo = ?, email = ? WHERE id_usuario = ?',
      [nombreCompleto, email, actual.id_usuario]
    );

    if (actual.id_cliente) {
      const razonSocial =
        typeof payload.razon_social === 'string' && payload.razon_social.trim()
          ? payload.razon_social.trim()
          : actual.razon_social;
      const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono_cliente;
      const direccion =
        payload.direccion_principal !== undefined ? payload.direccion_principal : actual.direccion_principal;

      await conn.execute(
        'UPDATE clientes SET razon_social = ?, telefono = ?, direccion_principal = ? WHERE id_cliente = ?',
        [razonSocial, telefono, direccion, actual.id_cliente]
      );
    }

    if (actual.id_tecnico) {
      const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono_tecnico;
      const disponible =
        payload.disponible !== undefined ? (Number(payload.disponible) ? 1 : 0) : actual.disponible;

      await conn.execute(
        'UPDATE tecnicos SET telefono = ?, disponible = ? WHERE id_tecnico = ?',
        [telefono, disponible, actual.id_tecnico]
      );
    }

    await conn.commit();
    return await usuarioRepository.findByIdWithProfile(actual.id_usuario);
  } catch (err) {
    await conn.rollback();
    handleDuplicateError(err);
  } finally {
    conn.release();
  }
}

async function listarUsuarios(query) {
  return usuarioRepository.listUsers(query || {});
}

async function listarRoles() {
  return usuarioRepository.listRoles();
}

async function obtenerUsuarioPorId(idUsuario) {
  const user = await usuarioRepository.findByIdWithProfile(idUsuario);
  if (!user) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }
  return user;
}

async function crearUsuario(payload) {
  const {
    id_rol,
    nombre_completo,
    email,
    password,
    activo = 1,
    razon_social,
    ruc_cedula,
    telefono,
    direccion_principal,
    codigo_empleado,
    disponible = 1,
    capacidad_maxima = 5,
    especialidades = [],
  } = payload || {};

  if (!id_rol || !nombre_completo || !email || !password || String(password).length < 8) {
    throw createHttpError(400, 'Debe enviar id_rol, nombre_completo, email y password (minimo 8 caracteres).');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const rolObj = await usuarioRepository.findRoleById(Number(id_rol), conn);
    if (!rolObj) {
      throw createHttpError(400, 'El rol especificado no existe.');
    }

    const rolNombre = String(rolObj.nombre).toLowerCase();
    const passwordHash = await bcrypt.hash(String(password), 10);
    const activoVal = Number(activo) ? 1 : 0;

    const [userRes] = await conn.execute(
      `INSERT INTO usuarios (id_rol, nombre_completo, email, password_hash, activo)
       VALUES (?, ?, ?, ?, ?)`,
      [rolObj.id_rol, String(nombre_completo).trim(), String(email).trim().toLowerCase(), passwordHash, activoVal]
    );
    const nuevoUsuarioId = userRes.insertId;

    if (rolNombre === 'cliente') {
      if (!razon_social || !ruc_cedula) {
        throw createHttpError(400, 'Para rol cliente debe enviar razon_social y ruc_cedula.');
      }
      await conn.execute(
        `INSERT INTO clientes (id_usuario, razon_social, ruc_cedula, telefono, direccion_principal, activo)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          nuevoUsuarioId,
          String(razon_social).trim(),
          String(ruc_cedula).trim(),
          telefono ? String(telefono).trim() : null,
          direccion_principal ? String(direccion_principal).trim() : null,
          activoVal,
        ]
      );
    }

    if (rolNombre === 'tecnico') {
      if (!codigo_empleado) {
        throw createHttpError(400, 'Para rol tecnico debe enviar codigo_empleado.');
      }
      const capMax = Number(capacidad_maxima) || 5;
      if (capMax <= 0) {
        throw createHttpError(400, 'La capacidad_maxima del tecnico debe ser mayor a 0.');
      }

      const [tecRes] = await conn.execute(
        `INSERT INTO tecnicos (id_usuario, codigo_empleado, telefono, disponible, capacidad_maxima, activo)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          nuevoUsuarioId,
          String(codigo_empleado).trim().toUpperCase(),
          telefono ? String(telefono).trim() : null,
          Number(disponible) ? 1 : 0,
          capMax,
          activoVal,
        ]
      );

      if (Array.isArray(especialidades) && especialidades.length > 0) {
        for (const idEsp of especialidades) {
          await conn.execute(
            'INSERT IGNORE INTO tecnico_especialidades (id_tecnico, id_especialidad) VALUES (?, ?)',
            [tecRes.insertId, Number(idEsp)]
          );
        }
      }
    }

    await conn.commit();
    return await usuarioRepository.findByIdWithProfile(nuevoUsuarioId);
  } catch (err) {
    await conn.rollback();
    handleDuplicateError(err);
  } finally {
    conn.release();
  }
}

async function actualizarUsuario(idUsuario, payload) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const actual = await usuarioRepository.findByIdWithProfile(idUsuario, conn);
    if (!actual) {
      throw createHttpError(404, 'Usuario no encontrado.');
    }

    const nombreCompleto =
      typeof payload.nombre_completo === 'string' && payload.nombre_completo.trim()
        ? payload.nombre_completo.trim()
        : actual.nombre_completo;
    const email =
      typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim().toLowerCase()
        : actual.email;
    const activo = payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : actual.activo;

    await conn.execute(
      'UPDATE usuarios SET nombre_completo = ?, email = ?, activo = ? WHERE id_usuario = ?',
      [nombreCompleto, email, activo, actual.id_usuario]
    );

    if (actual.id_cliente) {
      const razonSocial =
        typeof payload.razon_social === 'string' && payload.razon_social.trim()
          ? payload.razon_social.trim()
          : actual.razon_social;
      const rucCedula =
        typeof payload.ruc_cedula === 'string' && payload.ruc_cedula.trim()
          ? payload.ruc_cedula.trim()
          : actual.ruc_cedula;
      const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono_cliente;
      const direccion =
        payload.direccion_principal !== undefined ? payload.direccion_principal : actual.direccion_principal;

      await conn.execute(
        `UPDATE clientes
         SET razon_social = ?, ruc_cedula = ?, telefono = ?, direccion_principal = ?, activo = ?
         WHERE id_cliente = ?`,
        [razonSocial, rucCedula, telefono, direccion, activo, actual.id_cliente]
      );
    }

    if (actual.id_tecnico) {
      const codigoEmpleado =
        typeof payload.codigo_empleado === 'string' && payload.codigo_empleado.trim()
          ? payload.codigo_empleado.trim().toUpperCase()
          : actual.codigo_empleado;
      const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono_tecnico;
      const disponible =
        payload.disponible !== undefined ? (Number(payload.disponible) ? 1 : 0) : actual.disponible;
      const capacidadMaxima =
        payload.capacidad_maxima !== undefined ? Number(payload.capacidad_maxima) : actual.capacidad_maxima;

      if (!Number.isInteger(capacidadMaxima) || capacidadMaxima <= 0) {
        throw createHttpError(400, 'La capacidad_maxima debe ser un entero positivo.');
      }

      await conn.execute(
        `UPDATE tecnicos
         SET codigo_empleado = ?, telefono = ?, disponible = ?, capacidad_maxima = ?, activo = ?
         WHERE id_tecnico = ?`,
        [codigoEmpleado, telefono, disponible, capacidadMaxima, activo, actual.id_tecnico]
      );

      if (Array.isArray(payload.especialidades)) {
        await conn.execute('DELETE FROM tecnico_especialidades WHERE id_tecnico = ?', [actual.id_tecnico]);
        for (const idEsp of payload.especialidades) {
          await conn.execute(
            'INSERT INTO tecnico_especialidades (id_tecnico, id_especialidad) VALUES (?, ?)',
            [actual.id_tecnico, Number(idEsp)]
          );
        }
      }
    }

    await conn.commit();
    return await usuarioRepository.findByIdWithProfile(actual.id_usuario);
  } catch (err) {
    await conn.rollback();
    handleDuplicateError(err);
  } finally {
    conn.release();
  }
}

async function resetPasswordAdmin(idUsuario, nuevaPassword) {
  if (typeof nuevaPassword !== 'string' || nuevaPassword.length < 8) {
    throw createHttpError(400, 'La nueva contrasena debe tener al menos 8 caracteres.');
  }

  const actual = await usuarioRepository.findByIdWithProfile(idUsuario);
  if (!actual) {
    throw createHttpError(404, 'Usuario no encontrado.');
  }

  const hash = await bcrypt.hash(nuevaPassword, 10);
  await pool.execute('UPDATE usuarios SET password_hash = ? WHERE id_usuario = ?', [hash, actual.id_usuario]);

  return { message: 'Contrasena actualizada administrativamente.' };
}

module.exports = {
  obtenerMiPerfil,
  actualizarMiPerfil,
  listarUsuarios,
  listarRoles,
  obtenerUsuarioPorId,
  crearUsuario,
  actualizarUsuario,
  resetPasswordAdmin,
};