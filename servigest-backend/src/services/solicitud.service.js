const repo = require('../repositories/solicitud.repository');
const { notificarDesdeBD } = require('./notificacion.service');
const { emitEventoOperativo } = require('../config/socket');

const ESTADOS_TECNICO_PERMITIDOS = ['en_proceso', 'pendiente_informacion', 'resuelta'];

const TRANSICIONES_NO_ADMIN = {
  registrada: ['aprobada', 'asignada', 'cancelada'],
  aprobada: ['asignada', 'cancelada'],
  asignada: ['en_proceso', 'pendiente_informacion', 'resuelta', 'cancelada'],
  en_proceso: ['pendiente_informacion', 'resuelta', 'cancelada'],
  pendiente_informacion: ['en_proceso', 'resuelta', 'cancelada'],
  resuelta: ['cerrada', 'en_proceso'],
  cerrada: [],
  cancelada: [],
};

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function buildTicketCode() {
  const now = new Date();
  const y = now.getFullYear();
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `SRG-${y}-${rnd}`;
}

function normalizePagination(query = {}) {
  const parsedPage = Number.parseInt(query.page, 10);
  const parsedLimit = Number.parseInt(query.limit, 10);

  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const rawLimit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : 10;
  const limit = Math.min(rawLimit, 100);

  return { page, limit };
}

async function listarSolicitudes(query, user) {
  let idClienteFiltro = null;
  let idTecnicoFiltro = null;

  if (user.rol === 'cliente') {
    if (!user.id_cliente) throw createHttpError(403, 'Perfil de cliente no asociado.');
    idClienteFiltro = user.id_cliente;
  } else if (user.rol === 'tecnico') {
    if (!user.id_tecnico) throw createHttpError(403, 'Perfil de tecnico no asociado.');
    idTecnicoFiltro = user.id_tecnico;
  }

  const { page, limit } = normalizePagination(query);

  return repo.findAllFiltered({
    rol: user.rol,
    idCliente: idClienteFiltro,
    idTecnico: idTecnicoFiltro,
    estado: query.estado,
    prioridad: query.prioridad,
    buscar: query.buscar,
    page,
    limit,
  });
}

async function obtenerDetalleSolicitud(idSolicitud, user) {
  const solicitud = await repo.findById(idSolicitud);
  if (!solicitud) {
    throw createHttpError(404, 'Solicitud no encontrada.');
  }

  if (user.rol === 'cliente' && solicitud.id_cliente !== user.id_cliente) {
    throw createHttpError(403, 'Un cliente solo puede consultar sus propias solicitudes.');
  }

  if (user.rol === 'tecnico' && solicitud.id_tecnico_actual !== user.id_tecnico) {
    throw createHttpError(403, 'Un tecnico solo puede consultar solicitudes asignadas a su cargo.');
  }

  return solicitud;
}

async function crearSolicitud(payload, user) {
  let idCliente = payload.id_cliente;
  if (user.rol === 'cliente') {
    idCliente = user.id_cliente;
  }

  if (
    !idCliente ||
    !payload.id_categoria ||
    !payload.prioridad ||
    !payload.descripcion ||
    !payload.sede ||
    !payload.equipo_afectado
  ) {
    throw createHttpError(400, 'Faltan campos obligatorios para registrar la solicitud.');
  }

  const cliente = await repo.getClienteById(idCliente);
  if (!cliente || !cliente.activo) {
    throw createHttpError(400, 'El cliente indicado no existe o esta inactivo.');
  }

  const categoria = await repo.getCategoriaConEspecialidad(payload.id_categoria);
  if (!categoria || !categoria.activo) {
    throw createHttpError(400, 'La categoria de servicio no existe o esta inactiva.');
  }

  const sla = await repo.getSlaByPrioridad(payload.prioridad);
  if (!sla) {
    throw createHttpError(400, 'No existe parametro SLA configurado para la prioridad indicada.');
  }

  const estadoRegistrada = await repo.getEstadoByCodigo('registrada');
  if (!estadoRegistrada) {
    throw createHttpError(500, 'Estado inicial "registrada" no encontrado en catalogo.');
  }

  const fechaCreacion = new Date();
  const fechaLimiteSla = new Date(
    fechaCreacion.getTime() + sla.horas_plazo_atencion * 60 * 60 * 1000
  );

  const conn = await repo.pool.getConnection();
  try {
    await conn.beginTransaction();

    let idSolicitud = null;
    let codigoTicket = null;

    for (let intento = 0; intento < 5; intento += 1) {
      const candidateCode = buildTicketCode();
      try {
        const [insertRes] = await conn.execute(
          `
          INSERT INTO solicitudes (
            codigo_ticket, id_cliente, id_categoria, id_estado_actual,
            id_tecnico_actual, prioridad, descripcion, sede, equipo_afectado,
            adjunto_url, fecha_creacion, fecha_limite_sla
          ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            candidateCode,
            idCliente,
            payload.id_categoria,
            estadoRegistrada.id_estado,
            payload.prioridad,
            payload.descripcion.trim(),
            payload.sede.trim(),
            payload.equipo_afectado.trim(),
            payload.adjunto_url ? payload.adjunto_url.trim() : null,
            fechaCreacion,
            fechaLimiteSla,
          ]
        );
        idSolicitud = insertRes.insertId;
        codigoTicket = candidateCode;
        break;
      } catch (err) {
        if (err?.code === 'ER_DUP_ENTRY' && intento < 4) {
          continue;
        }
        throw err;
      }
    }

    await repo.insertHistorial(
      {
        idSolicitud,
        idUsuarioResponsable: user.id_usuario,
        idEstadoAnterior: null,
        idEstadoNuevo: estadoRegistrada.id_estado,
        observacion: `Solicitud ${codigoTicket} registrada en el sistema.`,
      },
      conn
    );

    const idNoti = await repo.insertNotificacion(
      {
        idUsuarioDestino: cliente.id_usuario,
        idSolicitud,
        tipoEvento: 'registro',
        mensaje: `Tu solicitud ${codigoTicket} fue registrada con limite SLA ${fechaLimiteSla.toISOString()}.`,
      },
      conn
    );

    await conn.commit();

    await notificarDesdeBD(idNoti);
    emitEventoOperativo('solicitud:creada', {
      id_solicitud: idSolicitud,
      codigo_ticket: codigoTicket,
    });

    return await repo.findById(idSolicitud);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function asignarTecnico(idSolicitud, payload, user) {
  const { id_tecnico: idTecnico, motivo_reasignacion: motivo } = payload;
  if (!idTecnico) {
    throw createHttpError(400, 'Debe indicar id_tecnico para realizar la asignacion.');
  }

  const solicitud = await repo.findById(idSolicitud);
  if (!solicitud) {
    throw createHttpError(404, 'Solicitud no encontrada.');
  }

  if (solicitud.estado_codigo === 'cerrada' || solicitud.estado_codigo === 'cancelada') {
    throw createHttpError(
      409,
      'No se puede asignar tecnico a una solicitud cerrada o cancelada.'
    );
  }

  const esReasignacion = Boolean(solicitud.id_tecnico_actual);
  if (esReasignacion && (!motivo || !motivo.trim())) {
    throw createHttpError(400, 'Debe indicar motivo_reasignacion al reasignar una solicitud.');
  }

  const tecnico = await repo.getTecnicoElegible(idTecnico, solicitud.id_especialidad_requerida);
  if (!tecnico || !tecnico.activo) {
    throw createHttpError(404, 'Tecnico no encontrado o inactivo.');
  }

  if (!tecnico.disponible) {
    throw createHttpError(409, 'El tecnico seleccionado no esta disponible.');
  }

  if (!tecnico.tiene_especialidad) {
    throw createHttpError(
      409,
      'El tecnico no cuenta con la especialidad requerida para esta categoria.'
    );
  }

  const cargaSinEstaSolicitud =
    solicitud.id_tecnico_actual === tecnico.id_tecnico
      ? Math.max(0, Number(tecnico.carga_actual) - 1)
      : Number(tecnico.carga_actual);

  if (cargaSinEstaSolicitud >= Number(tecnico.capacidad_maxima)) {
    throw createHttpError(
      409,
      'El tecnico ha alcanzado su capacidad maxima de carga activa.'
    );
  }

  const estadoAsignada = await repo.getEstadoByCodigo('asignada');
  if (!estadoAsignada) {
    throw createHttpError(500, 'Estado "asignada" no encontrado en catalogo.');
  }

  const nuevoEstadoId =
    solicitud.estado_codigo === 'registrada' || solicitud.estado_codigo === 'aprobada'
      ? estadoAsignada.id_estado
      : solicitud.id_estado_actual;

  const conn = await repo.pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute(
      'UPDATE asignaciones SET activa = 0 WHERE id_solicitud = ? AND activa = 1',
      [idSolicitud]
    );

    await conn.execute(
      `
      INSERT INTO asignaciones (id_solicitud, id_tecnico, id_asignado_por, motivo_reasignacion, activa)
      VALUES (?, ?, ?, ?, 1)
      `,
      [idSolicitud, tecnico.id_tecnico, user.id_usuario, esReasignacion ? motivo.trim() : null]
    );

    await conn.execute(
      'UPDATE solicitudes SET id_tecnico_actual = ?, id_estado_actual = ? WHERE id_solicitud = ?',
      [tecnico.id_tecnico, nuevoEstadoId, idSolicitud]
    );

    const obs = esReasignacion
      ? `Reasignada a ${tecnico.nombre_completo}. Motivo: ${motivo.trim()}`
      : `Asignada al tecnico ${tecnico.nombre_completo}.`;

    await repo.insertHistorial(
      {
        idSolicitud,
        idUsuarioResponsable: user.id_usuario,
        idEstadoAnterior: solicitud.id_estado_actual,
        idEstadoNuevo: nuevoEstadoId,
        observacion: obs,
      },
      conn
    );

    const idNoti = await repo.insertNotificacion(
      {
        idUsuarioDestino: tecnico.id_usuario,
        idSolicitud,
        tipoEvento: 'asignacion',
        mensaje: `Se te ha ${esReasignacion ? 'reasignado' : 'asignado'} la solicitud ${solicitud.codigo_ticket}.`,
      },
      conn
    );

    await conn.commit();

    await notificarDesdeBD(idNoti);
    emitEventoOperativo('solicitud:asignada', { id_solicitud: idSolicitud });

    return await repo.findById(idSolicitud);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function cambiarEstadoSolicitud(idSolicitud, payload, user) {
  const {
    estado_codigo: nuevoCodigo,
    observacion,
    resolucion_documentada: resolucionDoc,
    reapertura_autorizada: reaperturaAutorizada,
  } = payload;

  if (!nuevoCodigo || !observacion || !observacion.trim()) {
    throw createHttpError(
      400,
      'Debe enviar estado_codigo y una observacion de auditoria.'
    );
  }

  const solicitud = await repo.findById(idSolicitud);
  if (!solicitud) {
    throw createHttpError(404, 'Solicitud no encontrada.');
  }

  const estadoNuevo = await repo.getEstadoByCodigo(nuevoCodigo);
  if (!estadoNuevo) {
    throw createHttpError(400, 'El estado destino indicado no es valido.');
  }

  if (solicitud.id_estado_actual === estadoNuevo.id_estado) {
    throw createHttpError(409, 'La solicitud ya se encuentra en ese estado.');
  }

  if (solicitud.estado_codigo === 'cancelada' && user.rol !== 'administrador') {
    throw createHttpError(409, 'Una solicitud cancelada no puede cambiar de estado.');
  }

  if (user.rol === 'cliente') {
    if (solicitud.id_cliente !== user.id_cliente) {
      throw createHttpError(403, 'No puede modificar solicitudes de otro cliente.');
    }
    if (estadoNuevo.codigo !== 'cancelada' || solicitud.estado_codigo !== 'registrada') {
      throw createHttpError(
        403,
        'El cliente solo puede cancelar sus solicitudes en estado registrada.'
      );
    }
  }

  if (user.rol === 'tecnico') {
    if (solicitud.id_tecnico_actual !== user.id_tecnico) {
      throw createHttpError(
        403,
        'Un tecnico solo puede modificar solicitudes asignadas a su cargo.'
      );
    }
    if (!ESTADOS_TECNICO_PERMITIDOS.includes(estadoNuevo.codigo)) {
      throw createHttpError(
        403,
        'El tecnico no esta autorizado para aplicar ese estado.'
      );
    }
  }

  if (solicitud.estado_codigo === 'cerrada') {
    if (user.rol !== 'administrador' || !reaperturaAutorizada) {
      throw createHttpError(
        409,
        'Una solicitud cerrada no puede cambiar de estado sin reapertura autorizada por administrador.'
      );
    }
  } else if (user.rol !== 'administrador') {
    const permitidos = TRANSICIONES_NO_ADMIN[solicitud.estado_codigo] || [];
    if (!permitidos.includes(estadoNuevo.codigo)) {
      throw createHttpError(
        409,
        `Transicion de estado no permitida de "${solicitud.estado_codigo}" a "${estadoNuevo.codigo}".`
      );
    }
  }

  const resolucionFinal = resolucionDoc ? resolucionDoc.trim() : solicitud.resolucion_documentada;
  if (estadoNuevo.codigo === 'cerrada') {
    if (!resolucionFinal || resolucionFinal.length < 10) {
      throw createHttpError(
        400,
        'No se puede cerrar una solicitud sin resolucion documentada valida.'
      );
    }
  }

  const now = new Date();
  const fechaResolucion =
    estadoNuevo.codigo === 'resuelta'
      ? solicitud.fecha_resolucion || now
      : solicitud.fecha_resolucion;
  const fechaCierre = estadoNuevo.codigo === 'cerrada' ? now : null;

  const conn = await repo.pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute(
      `
      UPDATE solicitudes
      SET id_estado_actual = ?,
          resolucion_documentada = ?,
          fecha_resolucion = ?,
          fecha_cierre = ?
      WHERE id_solicitud = ?
      `,
      [estadoNuevo.id_estado, resolucionFinal || null, fechaResolucion, fechaCierre, idSolicitud]
    );

    const obsFinal =
      solicitud.estado_codigo === 'cerrada'
        ? `[REAPERTURA AUTORIZADA] ${observacion.trim()}`
        : observacion.trim();

    await repo.insertHistorial(
      {
        idSolicitud,
        idUsuarioResponsable: user.id_usuario,
        idEstadoAnterior: solicitud.id_estado_actual,
        idEstadoNuevo: estadoNuevo.id_estado,
        observacion: obsFinal,
      },
      conn
    );

    const tipoEvento =
      estadoNuevo.codigo === 'cerrada'
        ? 'cierre'
        : estadoNuevo.codigo === 'pendiente_informacion'
        ? 'solicitud_informacion'
        : 'cambio_estado';

    const notiIds = [];
    if (solicitud.cliente_id_usuario) {
      const idNotiCliente = await repo.insertNotificacion(
        {
          idUsuarioDestino: solicitud.cliente_id_usuario,
          idSolicitud,
          tipoEvento,
          mensaje: `Solicitud ${solicitud.codigo_ticket} cambio a estado ${estadoNuevo.nombre}.`,
        },
        conn
      );
      notiIds.push(idNotiCliente);
    }

    if (
      solicitud.tecnico_id_usuario &&
      solicitud.tecnico_id_usuario !== user.id_usuario &&
      solicitud.tecnico_id_usuario !== solicitud.cliente_id_usuario
    ) {
      const idNotiTecnico = await repo.insertNotificacion(
        {
          idUsuarioDestino: solicitud.tecnico_id_usuario,
          idSolicitud,
          tipoEvento,
          mensaje: `Solicitud ${solicitud.codigo_ticket} cambio a estado ${estadoNuevo.nombre}.`,
        },
        conn
      );
      notiIds.push(idNotiTecnico);
    }

    await conn.commit();

    for (const idNoti of notiIds) {
      await notificarDesdeBD(idNoti);
    }
    emitEventoOperativo('solicitud:estado_actualizado', { id_solicitud: idSolicitud });

    return await repo.findById(idSolicitud);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function obtenerHistorial(idSolicitud, user) {
  await obtenerDetalleSolicitud(idSolicitud, user);
  return repo.findHistorialBySolicitud(idSolicitud);
}

module.exports = {
  listarSolicitudes,
  obtenerDetalleSolicitud,
  crearSolicitud,
  asignarTecnico,
  cambiarEstadoSolicitud,
  obtenerHistorial,
};