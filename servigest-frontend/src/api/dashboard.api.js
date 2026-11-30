import api from './axios';

export const dashboardApi = {
  indicadores: (params) => api.get('/dashboard/indicadores', { params }).then((r) => r.data),
};
