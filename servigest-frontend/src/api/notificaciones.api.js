import api from './axios';

export const notificacionesApi = {
  listar: (params) => api.get('/notificaciones', { params }).then((r) => r.data),
  marcarLeida: (id) => api.patch(`/notificaciones/${id}/leer`).then((r) => r.data),
  marcarTodasLeidas: () => api.patch('/notificaciones/leer-todas').then((r) => r.data),
};
