import { useEffect, useRef, useState } from 'react';
import { notificacionesApi } from '../api/notificaciones.api';
import { useAuth } from '../context/AuthContext';

export default function NotificacionesBell() {
  const { socket } = useAuth();
  const [items, setItems] = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [errorNoti, setErrorNoti] = useState('');
  const wrapperRef = useRef(null);

  async function cargarNotificaciones() {
    setErrorNoti('');
    try {
      const data = await notificacionesApi.listar({ limit: 10 });
      setItems(data.data || []);
      setNoLeidas(data.no_leidas || 0);
    } catch (err) {
      setErrorNoti(err.response?.data?.message || 'Error cargando notificaciones.');
    }
  }

  useEffect(() => {
    cargarNotificaciones();
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNueva = (noti) => {
      setItems((prev) => [noti, ...prev.slice(0, 9)]);
      setNoLeidas((prev) => prev + 1);
    };

    socket.on('notificacion:nueva', handleNueva);
    return () => {
      socket.off('notificacion:nueva', handleNueva);
    };
  }, [socket]);

  useEffect(() => {
    if (!abierto) return;

    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setAbierto(false);
      }
    }

    function handleEscape(e) {
      if (e.key === 'Escape') {
        setAbierto(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [abierto]);

  async function handleLeer(id) {
    setErrorNoti('');
    try {
      await notificacionesApi.marcarLeida(id);
      setItems((prev) => prev.map((n) => (n.id_notificacion === id ? { ...n, leida: 1 } : n)));
      setNoLeidas((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setErrorNoti(err.response?.data?.message || 'No se pudo marcar como leida.');
    }
  }

  async function handleLeerTodas() {
    setErrorNoti('');
    try {
      await notificacionesApi.marcarTodasLeidas();
      setItems((prev) => prev.map((n) => ({ ...n, leida: 1 })));
      setNoLeidas(0);
    } catch (err) {
      setErrorNoti(err.response?.data?.message || 'No se pudieron marcar todas como leidas.');
    }
  }

  return (
    <div className="noti-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className={`noti-trigger ${noLeidas > 0 ? 'has-unread' : ''}`}
        onClick={() => setAbierto((v) => !v)}
      >
        Alertas ({noLeidas})
      </button>

      {abierto && (
        <div className="noti-panel">
          <div className="noti-header">
            <strong>Notificaciones</strong>
            {noLeidas > 0 && (
              <button type="button" className="noti-mark-all" onClick={handleLeerTodas}>
                Marcar todas
              </button>
            )}
          </div>

          {errorNoti && <p className="field-error">{errorNoti}</p>}

          {items.length === 0 ? (
            <p className="muted noti-empty">Sin notificaciones recientes.</p>
          ) : (
            <ul className="noti-list">
              {items.map((n, idx) => (
                <li
                  key={n.id_notificacion ?? `${n.tipo_evento || 'noti'}-${idx}`}
                  className={n.leida ? 'leida' : 'no-leida'}
                >
                  <span className="noti-item-text">{n.mensaje}</span>
                  {!n.leida && n.id_notificacion && (
                    <button
                      type="button"
                      className="noti-read-btn"
                      onClick={() => handleLeer(n.id_notificacion)}
                    >
                      Leer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}