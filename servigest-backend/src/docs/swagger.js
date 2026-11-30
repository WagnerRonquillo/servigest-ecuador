const swaggerUi = require('swagger-ui-express');

const port = process.env.PORT || 3000;
const baseUrl = process.env.API_BASE_URL || `http://localhost:${port}`;

const errorContent = {
  'application/json': {
    schema: { $ref: '#/components/schemas/ErrorResponse' },
  },
};

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ServiGest Ecuador API',
    version: '1.0.0',
    description:
      'API REST para gestion de solicitudes de servicios tecnicos, asignacion de recursos, auditoria, notificaciones y dashboard.',
  },
  servers: [
    {
      url: baseUrl,
      description: 'Servidor configuracion actual',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', example: 'coordinador@servigest.ec' },
          password: { type: 'string', example: 'Password123!' },
        },
      },
      CrearSolicitudRequest: {
        type: 'object',
        required: ['id_categoria', 'prioridad', 'descripcion', 'sede', 'equipo_afectado'],
        properties: {
          id_cliente: { type: 'integer', example: 1 },
          id_categoria: { type: 'integer', example: 1 },
          prioridad: { type: 'string', enum: ['baja', 'media', 'alta', 'critica'], example: 'alta' },
          descripcion: { type: 'string', example: 'Caida de enlace principal en sede norte' },
          sede: { type: 'string', example: 'Matriz Norte - Guayaquil' },
          equipo_afectado: { type: 'string', example: 'Router Edge Cisco' },
          adjunto_url: { type: 'string', nullable: true, example: 'https://example.com/evidencia.png' },
        },
      },
      AsignarTecnicoRequest: {
        type: 'object',
        required: ['id_tecnico'],
        properties: {
          id_tecnico: { type: 'integer', example: 1 },
          motivo_reasignacion: { type: 'string', nullable: true, example: 'Mayor disponibilidad inmediata' },
        },
      },
      CambiarEstadoRequest: {
        type: 'object',
        required: ['estado_codigo', 'observacion'],
        properties: {
          estado_codigo: {
            type: 'string',
            enum: [
              'registrada',
              'aprobada',
              'asignada',
              'en_proceso',
              'pendiente_informacion',
              'resuelta',
              'cerrada',
              'cancelada',
            ],
            example: 'cerrada',
          },
          observacion: { type: 'string', example: 'Verificacion de servicio completada' },
          resolucion_documentada: {
            type: 'string',
            nullable: true,
            example: 'Se reemplazo modulo SFP y se normalizo el trafico.',
          },
          reapertura_autorizada: { type: 'boolean', example: false },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'No tiene permisos para esta accion.' },
        },
      },
    },
  },
  paths: {
    '/api/auth/login': {
      post: {
        tags: ['Autenticacion'],
        summary: 'Iniciar sesion y obtener JWT',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } },
        },
        responses: {
          200: { description: 'Autenticacion exitosa' },
          400: { description: 'Datos incompletos', content: errorContent },
          401: { description: 'Credenciales invalidas', content: errorContent },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Autenticacion'],
        summary: 'Cerrar sesion y revocar token JWT',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Sesion cerrada y token revocado' },
          401: { description: 'No autenticado', content: errorContent },
        },
      },
    },
    '/api/usuarios': {
      get: {
        tags: ['Usuarios'],
        summary: 'Listar usuarios del sistema',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Listado de usuarios' },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Sin permisos', content: errorContent },
        },
      },
    },
    '/api/catalogos/categorias': {
      get: {
        tags: ['Catalogos'],
        summary: 'Listar categorias de servicio',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'activo', in: 'query', schema: { type: 'integer', default: 1 } }],
        responses: {
          200: { description: 'Listado de categorias' },
          401: { description: 'No autenticado', content: errorContent },
        },
      },
    },
    '/api/solicitudes': {
      get: {
        tags: ['Solicitudes'],
        summary: 'Listado paginado y filtrado de solicitudes segun rol',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'estado', in: 'query', schema: { type: 'string' } },
          { name: 'prioridad', in: 'query', schema: { type: 'string' } },
          { name: 'buscar', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Listado paginado' },
          401: { description: 'No autenticado', content: errorContent },
        },
      },
      post: {
        tags: ['Solicitudes'],
        summary: 'Registrar una nueva solicitud con calculo de SLA',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CrearSolicitudRequest' } } },
        },
        responses: {
          201: { description: 'Solicitud registrada' },
          400: { description: 'Validacion fallida', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Rol no autorizado', content: errorContent },
        },
      },
    },
    '/api/solicitudes/{id}': {
      get: {
        tags: ['Solicitudes'],
        summary: 'Consultar detalle de una solicitud',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Detalle de solicitud' },
          400: { description: 'ID invalido', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Acceso denegado por propiedad/rol', content: errorContent },
          404: { description: 'No encontrada', content: errorContent },
        },
      },
    },
    '/api/solicitudes/{id}/asignaciones': {
      post: {
        tags: ['Solicitudes'],
        summary: 'Asignar o reasignar tecnico validando especialidad, disponibilidad y carga',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/AsignarTecnicoRequest' } } },
        },
        responses: {
          200: { description: 'Asignacion registrada' },
          400: { description: 'Falta motivo o datos invalidos', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Solo coordinador o administrador', content: errorContent },
          404: { description: 'Solicitud o tecnico no encontrado', content: errorContent },
          409: { description: 'Conflicto de regla de negocio', content: errorContent },
        },
      },
    },
    '/api/solicitudes/{id}/estado': {
      patch: {
        tags: ['Solicitudes'],
        summary: 'Cambiar estado con validacion de reglas y registro de auditoria',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CambiarEstadoRequest' } } },
        },
        responses: {
          200: { description: 'Estado actualizado' },
          400: { description: 'Falta observacion o resolucion documentada', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'No autorizado', content: errorContent },
          404: { description: 'Solicitud no encontrada', content: errorContent },
          409: { description: 'Transicion bloqueada', content: errorContent },
        },
      },
    },
    '/api/solicitudes/{id}/historial': {
      get: {
        tags: ['Solicitudes'],
        summary: 'Consultar historial inalterable de cambios',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Historial cronologico' },
          400: { description: 'ID invalido', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Acceso denegado', content: errorContent },
          404: { description: 'No encontrada', content: errorContent },
        },
      },
    },
    '/api/dashboard/indicadores': {
      get: {
        tags: ['Dashboard'],
        summary: 'Obtener metricas operativas y SLA filtradas',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'fecha_desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'fecha_hasta', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'prioridad', in: 'query', schema: { type: 'string' } },
          { name: 'sede', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Indicadores calculados' },
          400: { description: 'Filtros invalidos', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          403: { description: 'Perfil no asociado', content: errorContent },
        },
      },
    },
    '/api/notificaciones': {
      get: {
        tags: ['Notificaciones'],
        summary: 'Listar notificaciones del usuario autenticado',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'solo_no_leidas', in: 'query', schema: { type: 'boolean' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Lista de notificaciones y contador de no leidas' },
          401: { description: 'No autenticado', content: errorContent },
        },
      },
    },
    '/api/notificaciones/{id}/leer': {
      patch: {
        tags: ['Notificaciones'],
        summary: 'Marcar una notificacion como leida',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Notificacion marcada como leida' },
          400: { description: 'ID invalido', content: errorContent },
          401: { description: 'No autenticado', content: errorContent },
          404: { description: 'Notificacion no encontrada', content: errorContent },
        },
      },
    },
    '/api/notificaciones/leer-todas': {
      patch: {
        tags: ['Notificaciones'],
        summary: 'Marcar todas las notificaciones del usuario como leidas',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Notificaciones actualizadas' },
          401: { description: 'No autenticado', content: errorContent },
        },
      },
    },
  },
};

function setupSwagger(app) {
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get('/api/docs.json', (req, res) => res.json(swaggerSpec));
}

module.exports = { setupSwagger, swaggerSpec };