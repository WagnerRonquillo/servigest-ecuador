const { pool } = require('../config/db');
const repo = require('../repositories/catalogo.repository');

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function mapSqlError(err) {
  if (err?.code === 'ER_DUP_ENTRY') {
    throw httpError(409, 'Ya existe un registro con esos datos unicos.');
  }
  if (err?.code === 'ER_ROW_IS_REFERENCED_2') {
    throw httpError(409, 'No se puede eliminar el registro porque tiene registros relacionados.');
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    throw httpError(400, 'Datos invalidos o referencia inexistente.');
  }
  throw err;
}

// --- CLIENTES ---
async function obtenerClientes(query) {
  return repo.listClientes(query);
}

async function obtenerCliente(id) {
  const item = await repo.findClienteById(id);
  if (!item) throw httpError(404, 'Cliente no encontrado.');
  return item;
}

async function actualizarCliente(id, payload) {
  try {
    const actual = await repo.findClienteById(id);
    if (!actual) throw httpError(404, 'Cliente no encontrado.');

    const razonSocial =
      typeof payload.razon_social === 'string' && payload.razon_social.trim()
        ? payload.razon_social.trim()
        : actual.razon_social;
    const rucCedula =
      typeof payload.ruc_cedula === 'string' && payload.ruc_cedula.trim()
        ? payload.ruc_cedula.trim()
        : actual.ruc_cedula;
    const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono;
    const direccion =
      payload.direccion_principal !== undefined ? payload.direccion_principal : actual.direccion_principal;
    const activo = payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : actual.activo;

    await pool.execute(
      `UPDATE clientes
       SET razon_social = ?, ruc_cedula = ?, telefono = ?, direccion_principal = ?, activo = ?
       WHERE id_cliente = ?`,
      [razonSocial, rucCedula, telefono, direccion, activo, id]
    );

    return await repo.findClienteById(id);
  } catch (err) {
    mapSqlError(err);
  }
}

async function eliminarCliente(id) {
  const actual = await repo.findClienteById(id);
  if (!actual) throw httpError(404, 'Cliente no encontrado.');

  const refs = await repo.countSolicitudesByCliente(id);
  if (refs > 0) {
    throw httpError(409, 'No se puede eliminar el cliente porque tiene solicitudes registradas.');
  }

  try {
    await pool.execute('DELETE FROM clientes WHERE id_cliente = ?', [id]);
    return { message: 'Cliente eliminado correctamente.' };
  } catch (err) {
    mapSqlError(err);
  }
}

// --- TECNICOS ---
async function obtenerTecnicos(query) {
  return repo.listTecnicos(query);
}

async function obtenerTecnico(id) {
  const item = await repo.findTecnicoById(id);
  if (!item) throw httpError(404, 'Tecnico no encontrado.');
  return item;
}

async function actualizarTecnico(id, payload) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const actual = await repo.findTecnicoById(id, conn);
    if (!actual) throw httpError(404, 'Tecnico no encontrado.');

    const codigoEmpleado =
      typeof payload.codigo_empleado === 'string' && payload.codigo_empleado.trim()
        ? payload.codigo_empleado.trim().toUpperCase()
        : actual.codigo_empleado;
    const telefono = payload.telefono !== undefined ? payload.telefono : actual.telefono;
    const disponible =
      payload.disponible !== undefined ? (Number(payload.disponible) ? 1 : 0) : actual.disponible;
    const activo = payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : actual.activo;
    const capacidadMaxima =
      payload.capacidad_maxima !== undefined ? Number(payload.capacidad_maxima) : actual.capacidad_maxima;

    if (!Number.isInteger(capacidadMaxima) || capacidadMaxima <= 0) {
      throw httpError(400, 'La capacidad_maxima debe ser un entero positivo.');
    }

    await conn.execute(
      `UPDATE tecnicos
       SET codigo_empleado = ?, telefono = ?, disponible = ?, capacidad_maxima = ?, activo = ?
       WHERE id_tecnico = ?`,
      [codigoEmpleado, telefono, disponible, capacidadMaxima, activo, id]
    );

    if (Array.isArray(payload.especialidades)) {
      await conn.execute('DELETE FROM tecnico_especialidades WHERE id_tecnico = ?', [id]);
      for (const idEsp of payload.especialidades) {
        const esp = await repo.findEspecialidadById(Number(idEsp), conn);
        if (!esp || !esp.activo) {
          throw httpError(400, `La especialidad ${idEsp} no existe o esta inactiva.`);
        }
        await conn.execute(
          'INSERT INTO tecnico_especialidades (id_tecnico, id_especialidad) VALUES (?, ?)',
          [id, Number(idEsp)]
        );
      }
    }

    await conn.commit();
    return await repo.findTecnicoById(id);
  } catch (err) {
    await conn.rollback();
    mapSqlError(err);
  } finally {
    conn.release();
  }
}

async function eliminarTecnico(id) {
  const actual = await repo.findTecnicoById(id);
  if (!actual) throw httpError(404, 'Tecnico no encontrado.');

  const refs = await repo.countReferenciasTecnico(id);
  if (refs > 0) {
    throw httpError(409, 'No se puede eliminar el tecnico porque tiene solicitudes o asignaciones asociadas.');
  }

  try {
    await pool.execute('DELETE FROM tecnicos WHERE id_tecnico = ?', [id]);
    return { message: 'Tecnico eliminado correctamente.' };
  } catch (err) {
    mapSqlError(err);
  }
}

// --- ESPECIALIDADES ---
async function obtenerEspecialidades(query) {
  return repo.listEspecialidades(query);
}

async function crearEspecialidad(payload) {
  if (!payload?.nombre || !String(payload.nombre).trim()) {
    throw httpError(400, 'El nombre de la especialidad es obligatorio.');
  }
  try {
    const [res] = await pool.execute(
      'INSERT INTO especialidades (nombre, descripcion, activo) VALUES (?, ?, ?)',
      [
        String(payload.nombre).trim(),
        payload.descripcion ? String(payload.descripcion).trim() : null,
        payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : 1,
      ]
    );
    return await repo.findEspecialidadById(res.insertId);
  } catch (err) {
    mapSqlError(err);
  }
}

async function actualizarEspecialidad(id, payload) {
  const actual = await repo.findEspecialidadById(id);
  if (!actual) throw httpError(404, 'Especialidad no encontrada.');

  const nombre =
    typeof payload.nombre === 'string' && payload.nombre.trim() ? payload.nombre.trim() : actual.nombre;
  const descripcion =
    payload.descripcion !== undefined ? payload.descripcion : actual.descripcion;
  const activo = payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : actual.activo;

  try {
    await pool.execute(
      'UPDATE especialidades SET nombre = ?, descripcion = ?, activo = ? WHERE id_especialidad = ?',
      [nombre, descripcion, activo, id]
    );
    return await repo.findEspecialidadById(id);
  } catch (err) {
    mapSqlError(err);
  }
}

async function eliminarEspecialidad(id) {
  const actual = await repo.findEspecialidadById(id);
  if (!actual) throw httpError(404, 'Especialidad no encontrada.');

  const refs = await repo.countReferenciasEspecialidad(id);
  if (refs > 0) {
    throw httpError(409, 'No se puede eliminar la especialidad porque esta vinculada a categorias o tecnicos.');
  }

  try {
    await pool.execute('DELETE FROM especialidades WHERE id_especialidad = ?', [id]);
    return { message: 'Especialidad eliminada correctamente.' };
  } catch (err) {
    mapSqlError(err);
  }
}

// --- CATEGORIAS DE SERVICIO ---
async function obtenerCategorias(query) {
  return repo.listCategorias(query);
}

async function crearCategoria(payload) {
  if (!payload?.nombre || !String(payload.nombre).trim() || !payload?.id_especialidad_requerida) {
    throw httpError(400, 'Debe enviar nombre e id_especialidad_requerida.');
  }

  const esp = await repo.findEspecialidadById(Number(payload.id_especialidad_requerida));
  if (!esp || !esp.activo) {
    throw httpError(400, 'La especialidad requerida no existe o no esta activa.');
  }

  try {
    const [res] = await pool.execute(
      'INSERT INTO categorias_servicio (id_especialidad_requerida, nombre, descripcion, activo) VALUES (?, ?, ?, ?)',
      [
        esp.id_especialidad,
        String(payload.nombre).trim(),
        payload.descripcion ? String(payload.descripcion).trim() : null,
        payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : 1,
      ]
    );
    return await repo.findCategoriaById(res.insertId);
  } catch (err) {
    mapSqlError(err);
  }
}

async function actualizarCategoria(id, payload) {
  const actual = await repo.findCategoriaById(id);
  if (!actual) throw httpError(404, 'Categoria de servicio no encontrada.');

  const idEsp =
    payload.id_especialidad_requerida !== undefined
      ? Number(payload.id_especialidad_requerida)
      : actual.id_especialidad_requerida;

  const esp = await repo.findEspecialidadById(idEsp);
  if (!esp || !esp.activo) {
    throw httpError(400, 'La especialidad requerida no existe o no esta activa.');
  }

  const nombre =
    typeof payload.nombre === 'string' && payload.nombre.trim() ? payload.nombre.trim() : actual.nombre;
  const descripcion =
    payload.descripcion !== undefined ? payload.descripcion : actual.descripcion;
  const activo = payload.activo !== undefined ? (Number(payload.activo) ? 1 : 0) : actual.activo;

  try {
    await pool.execute(
      `UPDATE categorias_servicio
       SET id_especialidad_requerida = ?, nombre = ?, descripcion = ?, activo = ?
       WHERE id_categoria = ?`,
      [idEsp, nombre, descripcion, activo, id]
    );
    return await repo.findCategoriaById(id);
  } catch (err) {
    mapSqlError(err);
  }
}

async function eliminarCategoria(id) {
  const actual = await repo.findCategoriaById(id);
  if (!actual) throw httpError(404, 'Categoria de servicio no encontrada.');

  const refs = await repo.countSolicitudesByCategoria(id);
  if (refs > 0) {
    throw httpError(409, 'No se puede eliminar la categoria porque tiene solicitudes asociadas.');
  }

  try {
    await pool.execute('DELETE FROM categorias_servicio WHERE id_categoria = ?', [id]);
    return { message: 'Categoria de servicio eliminada correctamente.' };
  } catch (err) {
    mapSqlError(err);
  }
}

// --- PARAMETROS SLA ---
async function obtenerParametrosSla() {
  return repo.listParametrosSla();
}

async function actualizarParametroSla(id, payload) {
  const actual = await repo.findParametroSlaById(id);
  if (!actual) throw httpError(404, 'Parametro SLA no encontrado.');

  const plazo =
    payload.horas_plazo_atencion !== undefined
      ? Number(payload.horas_plazo_atencion)
      : actual.horas_plazo_atencion;
  const alerta =
    payload.horas_alerta_vencimiento !== undefined
      ? Number(payload.horas_alerta_vencimiento)
      : actual.horas_alerta_vencimiento;

  if (!Number.isInteger(plazo) || plazo <= 0 || !Number.isInteger(alerta) || alerta <= 0) {
    throw httpError(400, 'Las horas de plazo y alerta deben ser enteros positivos.');
  }
  if (alerta >= plazo) {
    throw httpError(400, 'Las horas de alerta de vencimiento deben ser menores que las horas de plazo.');
  }

  try {
    await pool.execute(
      `UPDATE parametros_sla
       SET horas_plazo_atencion = ?, horas_alerta_vencimiento = ?
       WHERE id_parametro = ?`,
      [plazo, alerta, id]
    );
    return await repo.findParametroSlaById(id);
  } catch (err) {
    mapSqlError(err);
  }
}

module.exports = {
  obtenerClientes,
  obtenerCliente,
  actualizarCliente,
  eliminarCliente,
  obtenerTecnicos,
  obtenerTecnico,
  actualizarTecnico,
  eliminarTecnico,
  obtenerEspecialidades,
  crearEspecialidad,
  actualizarEspecialidad,
  eliminarEspecialidad,
  obtenerCategorias,
  crearCategoria,
  actualizarCategoria,
  eliminarCategoria,
  obtenerParametrosSla,
  actualizarParametroSla,
};