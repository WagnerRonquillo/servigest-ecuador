const repo = require('../src/repositories/solicitud.repository');
const solicitudService = require('../src/services/solicitud.service');

jest.mock('../src/repositories/solicitud.repository');
jest.mock('../src/services/notificacion.service', () => ({
  notificarDesdeBD: jest.fn().mockResolvedValue(true),
}));
jest.mock('../src/config/socket', () => ({
  emitEventoOperativo: jest.fn(),
}));

describe('Reglas de negocio criticas - Solicitudes', () => {
  const mockConn = {
    beginTransaction: jest.fn().mockResolvedValue(),
    execute: jest.fn().mockResolvedValue([{ insertId: 99 }]),
    commit: jest.fn().mockResolvedValue(),
    rollback: jest.fn().mockResolvedValue(),
    release: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    repo.pool = {
      getConnection: jest.fn().mockResolvedValue(mockConn),
    };
  });

  test('1. Bloquea cerrar solicitud sin resolucion documentada', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 2,
      estado_codigo: 'resuelta',
      id_estado_actual: 6,
      resolucion_documentada: null,
      id_cliente: 1,
      id_tecnico_actual: 1,
    });
    repo.getEstadoByCodigo.mockResolvedValue({ id_estado: 7, codigo: 'cerrada', nombre: 'Cerrada' });

    await expect(
      solicitudService.cambiarEstadoSolicitud(
        2,
        { estado_codigo: 'cerrada', observacion: 'Cierre directo' },
        { id_usuario: 2, rol: 'coordinador' }
      )
    ).rejects.toThrow(/resolucion documentada/i);
  });

  test('2. Bloquea modificar solicitud cerrada sin reapertura autorizada', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 1,
      estado_codigo: 'cerrada',
      id_estado_actual: 7,
      id_cliente: 1,
      id_tecnico_actual: 1,
    });
    repo.getEstadoByCodigo.mockResolvedValue({ id_estado: 4, codigo: 'en_proceso', nombre: 'En Proceso' });

    await expect(
      solicitudService.cambiarEstadoSolicitud(
        1,
        { estado_codigo: 'en_proceso', observacion: 'Reabrir sin permiso' },
        { id_usuario: 2, rol: 'coordinador' }
      )
    ).rejects.toThrow(/reapertura autorizada/i);
  });

  test('3. Impide que un tecnico modifique solicitud no asignada a su cargo', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 2,
      estado_codigo: 'asignada',
      id_estado_actual: 3,
      id_cliente: 2,
      id_tecnico_actual: 2,
    });
    repo.getEstadoByCodigo.mockResolvedValue({ id_estado: 4, codigo: 'en_proceso', nombre: 'En Proceso' });

    await expect(
      solicitudService.cambiarEstadoSolicitud(
        2,
        { estado_codigo: 'en_proceso', observacion: 'Intento de otro tecnico' },
        { id_usuario: 3, rol: 'tecnico', id_tecnico: 1 }
      )
    ).rejects.toThrow(/asignadas a su cargo/i);
  });

  test('4. Impide que un cliente consulte solicitud ajena', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 2,
      id_cliente: 2,
      id_tecnico_actual: 2,
    });

    await expect(
      solicitudService.obtenerDetalleSolicitud(2, { id_usuario: 5, rol: 'cliente', id_cliente: 1 })
    ).rejects.toThrow(/sus propias solicitudes/i);
  });

  test('5. Rechaza asignacion si el tecnico no tiene la especialidad requerida', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 3,
      estado_codigo: 'registrada',
      id_estado_actual: 1,
      id_tecnico_actual: null,
      id_especialidad_requerida: 3,
    });
    repo.getTecnicoElegible.mockResolvedValue({
      id_tecnico: 2,
      id_usuario: 4,
      nombre_completo: 'Luis Paredes',
      activo: 1,
      disponible: 1,
      capacidad_maxima: 4,
      carga_actual: 1,
      tiene_especialidad: 0,
    });

    await expect(
      solicitudService.asignarTecnico(3, { id_tecnico: 2 }, { id_usuario: 2, rol: 'coordinador' })
    ).rejects.toThrow(/especialidad requerida/i);
  });

  test('6. Rechaza asignacion si el tecnico alcanzo su capacidad maxima', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 3,
      estado_codigo: 'registrada',
      id_estado_actual: 1,
      id_tecnico_actual: null,
      id_especialidad_requerida: 3,
    });
    repo.getTecnicoElegible.mockResolvedValue({
      id_tecnico: 1,
      id_usuario: 3,
      nombre_completo: 'Jorge Zambrano',
      activo: 1,
      disponible: 1,
      capacidad_maxima: 2,
      carga_actual: 2,
      tiene_especialidad: 1,
    });

    await expect(
      solicitudService.asignarTecnico(3, { id_tecnico: 1 }, { id_usuario: 2, rol: 'coordinador' })
    ).rejects.toThrow(/capacidad maxima/i);
  });

  test('7. Rechaza asignacion si el tecnico no esta disponible', async () => {
    repo.findById.mockResolvedValue({
      id_solicitud: 3,
      estado_codigo: 'registrada',
      id_estado_actual: 1,
      id_tecnico_actual: null,
      id_especialidad_requerida: 1,
    });
    repo.getTecnicoElegible.mockResolvedValue({
      id_tecnico: 1,
      id_usuario: 3,
      nombre_completo: 'Jorge Zambrano',
      activo: 1,
      disponible: 0,
      capacidad_maxima: 5,
      carga_actual: 0,
      tiene_especialidad: 1,
    });

    await expect(
      solicitudService.asignarTecnico(3, { id_tecnico: 1 }, { id_usuario: 2, rol: 'coordinador' })
    ).rejects.toThrow(/no esta disponible/i);
  });

  test('8. Calcula fecha_limite_sla automaticamente segun parametros_sla', async () => {
    repo.getClienteById.mockResolvedValue({ id_cliente: 1, id_usuario: 5, activo: 1 });
    repo.getCategoriaConEspecialidad.mockResolvedValue({ id_categoria: 1, activo: 1 });
    repo.getSlaByPrioridad.mockResolvedValue({ horas_plazo_atencion: 12, horas_alerta_vencimiento: 3 });
    repo.getEstadoByCodigo.mockResolvedValue({ id_estado: 1, codigo: 'registrada' });
    repo.insertHistorial.mockResolvedValue();
    repo.insertNotificacion.mockResolvedValue(10);
    repo.findById.mockResolvedValue({ id_solicitud: 99, codigo_ticket: 'SRG-2026-1234' });

    await solicitudService.crearSolicitud(
      {
        id_categoria: 1,
        prioridad: 'alta',
        descripcion: 'Falla de enlace en sucursal norte',
        sede: 'Matriz Norte',
        equipo_afectado: 'Switch Cisco',
      },
      { id_usuario: 5, rol: 'cliente', id_cliente: 1 }
    );

    const params = mockConn.execute.mock.calls[0][1];
    const fechaCreacion = params[9];
    const fechaLimiteSla = params[10];
    const diffHoras = (fechaLimiteSla.getTime() - fechaCreacion.getTime()) / (1000 * 60 * 60);

    expect(diffHoras).toBe(12);
  });
});