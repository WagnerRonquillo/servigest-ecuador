import { useEffect, useState } from 'react';
import { dashboardApi } from '../api/dashboard.api';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { socket } = useAuth();
  const [filtros, setFiltros] = useState({ fecha_desde: '', fecha_hasta: '', prioridad: '', sede: '' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function cargarMetricas(filtrosActivos = filtros) {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.indicadores({
        ...(filtrosActivos.fecha_desde ? { fecha_desde: filtrosActivos.fecha_desde } : {}),
        ...(filtrosActivos.fecha_hasta ? { fecha_hasta: filtrosActivos.fecha_hasta } : {}),
        ...(filtrosActivos.prioridad ? { prioridad: filtrosActivos.prioridad } : {}),
        ...(filtrosActivos.sede.trim() ? { sede: filtrosActivos.sede.trim() } : {}),
      });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudieron cargar los indicadores del dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargarMetricas(filtros);
  }, [filtros.fecha_desde, filtros.fecha_hasta, filtros.prioridad]);

  useEffect(() => {
    if (!socket) return;
    const refrescar = () => cargarMetricas(filtros);
    socket.on('solicitud:creada', refrescar);
    socket.on('solicitud:asignada', refrescar);
    socket.on('solicitud:estado_actualizado', refrescar);
    return () => {
      socket.off('solicitud:creada', refrescar);
      socket.off('solicitud:asignada', refrescar);
      socket.off('solicitud:estado_actualizado', refrescar);
    };
  }, [socket, filtros]);

  return (
    <div className="page">
      <div className="page-header">
        <h2>Dashboard Operativo y Gerencial</h2>
      </div>

      <div className="filters-bar card dashboard-filters">
        <label className="filter-field">
          <span>Desde</span>
          <input
            type="date"
            value={filtros.fecha_desde}
            onChange={(e) => setFiltros((p) => ({ ...p, fecha_desde: e.target.value }))}
          />
        </label>
        <label className="filter-field">
          <span>Hasta</span>
          <input
            type="date"
            value={filtros.fecha_hasta}
            onChange={(e) => setFiltros((p) => ({ ...p, fecha_hasta: e.target.value }))}
          />
        </label>
        <label className="filter-field">
          <span>Prioridad</span>
          <select
            value={filtros.prioridad}
            onChange={(e) => setFiltros((p) => ({ ...p, prioridad: e.target.value }))}
          >
            <option value="">Todas las prioridades</option>
            <option value="critica">critica</option>
            <option value="alta">alta</option>
            <option value="media">media</option>
            <option value="baja">baja</option>
          </select>
        </label>
        <label className="filter-field">
          <span>Sede</span>
          <input
            type="text"
            placeholder="Filtrar por sede..."
            value={filtros.sede}
            onChange={(e) => setFiltros((p) => ({ ...p, sede: e.target.value }))}
          />
        </label>
        <button
          type="button"
          className="btn-primary dashboard-apply-btn"
          onClick={() => cargarMetricas(filtros)}
        >
          Aplicar
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card">Calculando indicadores...</div>
      ) : !data ? (
        <div className="card">No hay indicadores disponibles para mostrar.</div>
      ) : (
        <>
          {data.resumen.total_solicitudes === 0 && (
            <div className="card muted">
              No se encontraron solicitudes registradas con los filtros actuales.
            </div>
          )}

          <div className="kpi-grid">
            <div className="card kpi-card">
              <span className="kpi-label">Total solicitudes</span>
              <strong>{data.resumen.total_solicitudes}</strong>
            </div>
            <div className="card kpi-card">
              <span className="kpi-label">Cumplimiento SLA</span>
              <strong>{data.resumen.porcentaje_cumplimiento_sla}%</strong>
            </div>
            <div className="card kpi-card">
              <span className="kpi-label">Proximas a vencer</span>
              <strong>{data.resumen.proximas_a_vencer}</strong>
            </div>
            <div className="card kpi-card">
              <span className="kpi-label">Promedio resolucion</span>
              <strong>{data.resumen.promedio_horas_resolucion} h</strong>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 className="panel-title">Solicitudes por estado</h3>
              {data.por_estado.length === 0 ? (
                <p className="muted">Sin registros por estado.</p>
              ) : (
                <ul className="metric-list">
                  {data.por_estado.map((item) => (
                    <li key={item.codigo} className="metric-row">
                      <span className={`badge estado-${item.codigo}`}>{item.nombre}</span>
                      <strong>{item.total}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h3 className="panel-title">Carga por tecnico</h3>
              {data.carga_por_tecnico.length === 0 ? (
                <p className="muted">No disponible para tu rol.</p>
              ) : (
                <ul className="metric-list">
                  {data.carga_por_tecnico.map((t) => {
                    const pct = Math.max(0, Math.min(100, Number(t.porcentaje_ocupacion) || 0));
                    return (
                      <li key={t.id_tecnico} className="tech-load-item">
                        <div className="tech-load-header">
                          <span>{t.tecnico_nombre}</span>
                          <strong>
                            {t.carga_activa}/{t.capacidad_maxima} ({t.porcentaje_ocupacion}%)
                          </strong>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}