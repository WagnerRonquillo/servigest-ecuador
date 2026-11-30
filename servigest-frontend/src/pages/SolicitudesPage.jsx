import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { solicitudesApi } from '../api/solicitudes.api';
import { useAuth } from '../context/AuthContext';

const ESTADOS = [
  '',
  'registrada',
  'aprobada',
  'asignada',
  'en_proceso',
  'pendiente_informacion',
  'resuelta',
  'cerrada',
  'cancelada',
];

export default function SolicitudesPage() {
  const { usuario, socket } = useAuth();
  const [solicitudes, setSolicitudes] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 8, total: 0, totalPages: 1 });
  const [filtros, setFiltros] = useState({ estado: '', prioridad: '', buscar: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [formAccion, setFormAccion] = useState({
    id_tecnico: '',
    motivo_reasignacion: '',
    estado_codigo: 'en_proceso',
    observacion: '',
    resolucion_documentada: '',
    reapertura_autorizada: false,
  });

  const tecnicosDisponibles = useMemo(() => {
    const mapa = new Map();

    solicitudes.forEach((s) => {
      if (s.id_tecnico) {
        mapa.set(Number(s.id_tecnico), {
          id_tecnico: Number(s.id_tecnico),
          nombre: s.tecnico_nombre || `Tecnico #${s.id_tecnico}`,
        });
      }
    });

    if (seleccionada?.id_tecnico) {
      const idActual = Number(seleccionada.id_tecnico);
      if (!mapa.has(idActual)) {
        mapa.set(idActual, {
          id_tecnico: idActual,
          nombre: seleccionada.tecnico_nombre || `Tecnico #${idActual}`,
        });
      }
    }

    return Array.from(mapa.values());
  }, [solicitudes, seleccionada]);

  async function cargarSolicitudes(pageOverride = pagination.page) {
    setLoading(true);
    setError('');
    try {
      const res = await solicitudesApi.listar({
        page: pageOverride,
        limit: pagination.limit,
        ...(filtros.estado ? { estado: filtros.estado } : {}),
        ...(filtros.prioridad ? { prioridad: filtros.prioridad } : {}),
        ...(filtros.buscar.trim() ? { buscar: filtros.buscar.trim() } : {}),
      });
      setSolicitudes(res.data || []);
      setPagination(res.pagination);
    } catch (err) {
      setError(err.response?.data?.message || 'Error al cargar solicitudes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargarSolicitudes(1);
  }, [filtros.estado, filtros.prioridad]);

  useEffect(() => {
    if (!socket) return;
    const refrescar = () => cargarSolicitudes();
    socket.on('solicitud:creada', refrescar);
    socket.on('solicitud:asignada', refrescar);
    socket.on('solicitud:estado_actualizado', refrescar);
    return () => {
      socket.off('solicitud:creada', refrescar);
      socket.off('solicitud:asignada', refrescar);
      socket.off('solicitud:estado_actualizado', refrescar);
    };
  }, [socket, filtros, pagination.page]);

  useEffect(() => {
    if (!seleccionada) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') cerrarModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [seleccionada]);

  function cerrarModal() {
    setSeleccionada(null);
    setModalError('');
  }

  function abrirDetalle(solicitud) {
    setModalError('');
    setSeleccionada(solicitud);
    setFormAccion((prev) => ({
      ...prev,
      id_tecnico: solicitud.id_tecnico ? String(solicitud.id_tecnico) : '',
      motivo_reasignacion: '',
      observacion: '',
      resolucion_documentada: solicitud.resolucion_documentada || '',
      reapertura_autorizada: false,
    }));
  }

  async function handleAsignar(e) {
    e.preventDefault();
    setModalError('');
    setGuardando(true);
    try {
      const actualizada = await solicitudesApi.asignar(seleccionada.id_solicitud, {
        id_tecnico: Number(formAccion.id_tecnico),
        motivo_reasignacion: formAccion.motivo_reasignacion || undefined,
      });
      await cargarSolicitudes();
      abrirDetalle(actualizada);
    } catch (err) {
      setModalError(err.response?.data?.message || 'No se pudo asignar el tecnico.');
    } finally {
      setGuardando(false);
    }
  }

  async function handleCambiarEstado(e) {
    e.preventDefault();
    setModalError('');
    setGuardando(true);
    try {
      const actualizada = await solicitudesApi.cambiarEstado(seleccionada.id_solicitud, {
        estado_codigo: formAccion.estado_codigo,
        observacion: formAccion.observacion,
        resolucion_documentada: formAccion.resolucion_documentada || undefined,
        reapertura_autorizada: formAccion.reapertura_autorizada,
      });
      await cargarSolicitudes();
      abrirDetalle(actualizada);
    } catch (err) {
      setModalError(err.response?.data?.message || 'No se pudo cambiar el estado.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <h2>Solicitudes de Servicio</h2>
        {['cliente', 'coordinador', 'administrador'].includes(usuario?.rol) && (
          <Link className="btn-primary" to="/solicitudes/nueva">
            + Nueva solicitud
          </Link>
        )}
      </div>

      <div className="filters-bar card">
        <input
          type="text"
          placeholder="Buscar por ticket, sede, equipo..."
          value={filtros.buscar}
          onChange={(e) => setFiltros((p) => ({ ...p, buscar: e.target.value }))}
        />
        <select
          value={filtros.estado}
          onChange={(e) => setFiltros((p) => ({ ...p, estado: e.target.value }))}
        >
          <option value="">Todos los estados</option>
          {ESTADOS.filter(Boolean).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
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
        <button type="button" className="btn-secondary" onClick={() => cargarSolicitudes(1)}>
          Buscar
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card">Cargando solicitudes...</div>
      ) : solicitudes.length === 0 ? (
        <div className="card">No hay solicitudes que coincidan con los filtros.</div>
      ) : (
        <div className="table-responsive card">
          <table>
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Cliente</th>
                <th>Sede / Equipo</th>
                <th>Prioridad</th>
                <th>Estado</th>
                <th>Tecnico</th>
                <th>Limite SLA</th>
                <th>Accion</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.id_solicitud}>
                  <td><strong>{s.codigo_ticket}</strong></td>
                  <td>{s.cliente_nombre}</td>
                  <td>{s.sede} — {s.equipo_afectado}</td>
                  <td><span className={`badge prio-${s.prioridad}`}>{s.prioridad}</span></td>
                  <td><span className="badge">{s.estado_nombre}</span></td>
                  <td>{s.tecnico_nombre || 'Sin asignar'}</td>
                  <td>{new Date(s.fecha_limite_sla).toLocaleString()}</td>
                  <td>
                    <button type="button" className="btn-secondary" onClick={() => abrirDetalle(s)}>
                      Gestionar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pagination-bar">
        <button
          type="button"
          className="btn-secondary"
          disabled={pagination.page <= 1}
          onClick={() => cargarSolicitudes(pagination.page - 1)}
        >
          Anterior
        </button>
        <span>
          Pagina {pagination.page} de {pagination.totalPages} ({pagination.total} registros)
        </span>
        <button
          type="button"
          className="btn-secondary"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => cargarSolicitudes(pagination.page + 1)}
        >
          Siguiente
        </button>
      </div>

      {seleccionada && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={cerrarModal}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Ticket {seleccionada.codigo_ticket}</h3>
                <span className="badge">{seleccionada.estado_nombre}</span>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Cerrar modal"
                onClick={cerrarModal}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-summary">
                <p>{seleccionada.descripcion}</p>
                <p>
                  <strong>Sede:</strong> {seleccionada.sede} · <strong>Equipo:</strong> {seleccionada.equipo_afectado}
                </p>
                <p>
                  <strong>Tecnico actual:</strong> {seleccionada.tecnico_nombre || 'Sin asignar'}
                </p>
              </div>

              {modalError && <div className="alert-error">{modalError}</div>}

              <div className="modal-actions-grid">
                {['coordinador', 'administrador'].includes(usuario?.rol) && (
                  <form className="modal-section-card" onSubmit={handleAsignar}>
                    <h4>1. Asignar o reasignar tecnico</h4>
                    <p className="field-hint">
                      Selecciona el tecnico responsable por nombre.
                    </p>
                    <select
                      value={formAccion.id_tecnico}
                      onChange={(e) => setFormAccion((p) => ({ ...p, id_tecnico: e.target.value }))}
                      required
                    >
                      <option value="">Selecciona un tecnico...</option>
                      {tecnicosDisponibles.map((tec) => (
                        <option key={tec.id_tecnico} value={tec.id_tecnico}>
                          {tec.nombre}
                        </option>
                      ))}
                    </select>
                    {seleccionada.id_tecnico && (
                      <input
                        type="text"
                        placeholder="Motivo de reasignacion (obligatorio)"
                        value={formAccion.motivo_reasignacion}
                        onChange={(e) =>
                          setFormAccion((p) => ({ ...p, motivo_reasignacion: e.target.value }))
                        }
                        required
                      />
                    )}
                    <div className="form-actions">
                      <button type="submit" className="btn-primary" disabled={guardando}>
                        Guardar asignacion
                      </button>
                    </div>
                  </form>
                )}

                <form className="modal-section-card" onSubmit={handleCambiarEstado}>
                  <h4>2. Cambiar estado del ticket</h4>
                  <p className="field-hint">
                    Actualiza el avance operativo y registra una observacion.
                  </p>
                  <select
                    value={formAccion.estado_codigo}
                    onChange={(e) => setFormAccion((p) => ({ ...p, estado_codigo: e.target.value }))}
                  >
                    {ESTADOS.filter(Boolean).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Observacion / justificacion (obligatoria)"
                    value={formAccion.observacion}
                    onChange={(e) => setFormAccion((p) => ({ ...p, observacion: e.target.value }))}
                    required
                  />
                  {formAccion.estado_codigo === 'cerrada' && (
                    <textarea
                      placeholder="Resolucion documentada (minimo 10 caracteres)"
                      value={formAccion.resolucion_documentada}
                      onChange={(e) =>
                        setFormAccion((p) => ({ ...p, resolucion_documentada: e.target.value }))
                      }
                      required
                    />
                  )}
                  {usuario?.rol === 'administrador' && seleccionada.estado_codigo === 'cerrada' && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={formAccion.reapertura_autorizada}
                        onChange={(e) =>
                          setFormAccion((p) => ({ ...p, reapertura_autorizada: e.target.checked }))
                        }
                      />
                      Reapertura autorizada por administracion
                    </label>
                  )}
                  <div className="form-actions">
                    <button type="submit" className="btn-primary" disabled={guardando}>
                      Actualizar estado
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={cerrarModal}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
