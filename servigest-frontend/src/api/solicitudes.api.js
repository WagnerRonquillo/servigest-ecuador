import api from './axios';

export const solicitudesApi = {
  listar: (params) => api.get('/solicitudes', { params }).then((r) => r.data),
  detalle: (id) => api.get(`/solicitudes/${id}`).then((r) => r.data),
  crear: (payload) => api.post('/solicitudes', payload).then((r) => r.data),
  asignar: (id, payload) => api.post(`/solicitudes/${id}/asignaciones`, payload).then((r) => r.data),
  cambiarEstado: (id, payload) => api.patch(`/solicitudes/${id}/estado`, payload).then((r) => r.data),
  historial: (id) => api.get(`/solicitudes/${id}/historial`).then((r) => r.data),
};
