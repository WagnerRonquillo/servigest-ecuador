const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { pool } = require('../src/config/db');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_servigest';

function makeToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('Integracion API y Flujos E2E - Autenticacion, Catalogos y Solicitudes', () => {
  let solicitudId;

  afterAll(async () => {
    if (solicitudId) {
      await pool.execute('DELETE FROM solicitudes WHERE id_solicitud = ?', [solicitudId]);
    }
    await pool.end();
  });

  test('GET /api/solicitudes sin token devuelve 401', async () => {
    const res = await request(app).get('/api/solicitudes');
    expect(res.statusCode).toBe(401);
  });

  test('POST /api/solicitudes/:id/asignaciones con rol cliente devuelve 403', async () => {
    const tokenCliente = makeToken({
      id_usuario: 5,
      rol: 'cliente',
      id_cliente: 1,
      id_tecnico: null,
    });

    const res = await request(app)
      .post('/api/solicitudes/3/asignaciones')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ id_tecnico: 1 });

    expect(res.statusCode).toBe(403);
  });

  test('POST /api/solicitudes con datos incompletos devuelve 400', async () => {
    const tokenCliente = makeToken({
      id_usuario: 5,
      rol: 'cliente',
      id_cliente: 1,
      id_tecnico: null,
    });

    const res = await request(app)
      .post('/api/solicitudes')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ prioridad: 'media' });

    expect(res.statusCode).toBe(400);
  });

  test('Flujo E2E 1: Registro -> Asignacion -> Atencion (en_proceso -> resuelta)', async () => {
    const tokenCliente = makeToken({ id_usuario: 5, rol: 'cliente', id_cliente: 1, id_tecnico: null });
    const tokenCoord = makeToken({ id_usuario: 2, rol: 'coordinador', id_cliente: null, id_tecnico: null });
    const tokenTec1 = makeToken({ id_usuario: 3, rol: 'tecnico', id_cliente: null, id_tecnico: 1 });

    const crearRes = await request(app)
      .post('/api/solicitudes')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({
        id_categoria: 1,
        prioridad: 'alta',
        descripcion: 'Corte intermitente en switch principal',
        sede: 'Matriz Norte',
        equipo_afectado: 'Switch Catalyst 2960',
      });
    expect(crearRes.statusCode).toBe(201);
    solicitudId = crearRes.body.id_solicitud;

    const asigRes = await request(app)
      .post(`/api/solicitudes/${solicitudId}/asignaciones`)
      .set('Authorization', `Bearer ${tokenCoord}`)
      .send({ id_tecnico: 1 });
    expect(asigRes.statusCode).toBe(200);
    expect(asigRes.body.estado_codigo).toBe('asignada');

    const procRes = await request(app)
      .patch(`/api/solicitudes/${solicitudId}/estado`)
      .set('Authorization', `Bearer ${tokenTec1}`)
      .send({ estado_codigo: 'en_proceso', observacion: 'Diagnostico iniciado.' });
    expect(procRes.statusCode).toBe(200);

    const resRes = await request(app)
      .patch(`/api/solicitudes/${solicitudId}/estado`)
      .set('Authorization', `Bearer ${tokenTec1}`)
      .send({
        estado_codigo: 'resuelta',
        observacion: 'Puerto reparado y probado.',
        resolucion_documentada: 'Se reemplazo cable patch y se valido enlace estable.',
      });
    expect(resRes.statusCode).toBe(200);
    expect(resRes.body.estado_codigo).toBe('resuelta');
  });

  test('Flujo E2E 2: Consulta -> Seguimiento -> Cierre y bloqueo de retroceso', async () => {
    const tokenCliente = makeToken({ id_usuario: 5, rol: 'cliente', id_cliente: 1, id_tecnico: null });
    const tokenCoord = makeToken({ id_usuario: 2, rol: 'coordinador', id_cliente: null, id_tecnico: null });

    const detRes = await request(app)
      .get(`/api/solicitudes/${solicitudId}`)
      .set('Authorization', `Bearer ${tokenCliente}`);
    expect(detRes.statusCode).toBe(200);

    const histRes = await request(app)
      .get(`/api/solicitudes/${solicitudId}/historial`)
      .set('Authorization', `Bearer ${tokenCliente}`);
    expect(histRes.statusCode).toBe(200);
    expect(histRes.body.length).toBeGreaterThanOrEqual(4);

    const cerrarRes = await request(app)
      .patch(`/api/solicitudes/${solicitudId}/estado`)
      .set('Authorization', `Bearer ${tokenCoord}`)
      .send({ estado_codigo: 'cerrada', observacion: 'Cierre conforme del servicio.' });
    expect(cerrarRes.statusCode).toBe(200);
    expect(cerrarRes.body.estado_codigo).toBe('cerrada');

    const retrocesoRes = await request(app)
      .patch(`/api/solicitudes/${solicitudId}/estado`)
      .set('Authorization', `Bearer ${tokenCoord}`)
      .send({ estado_codigo: 'en_proceso', observacion: 'Intento de reapertura sin autorizacion.' });
    expect(retrocesoRes.statusCode).toBe(409);
  });
});