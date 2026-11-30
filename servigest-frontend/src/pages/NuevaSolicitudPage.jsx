import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import api from '../api/axios';
import { solicitudesApi } from '../api/solicitudes.api';
import { useAuth } from '../context/AuthContext';

const CATEGORIAS_FALLBACK = [
  { id_categoria: 1, nombre: 'Falla de Red / Internet Corporativo' },
  { id_categoria: 2, nombre: 'Mantenimiento de Aire Acondicionado' },
  { id_categoria: 3, nombre: 'Reparacion de Servidor / UPS' },
];

const CLIENTES_FALLBACK = [
  { id_cliente: 1, nombre: 'Cliente #1 (Principal)' },
  { id_cliente: 2, nombre: 'Cliente #2' },
];

const schema = z.object({
  id_cliente: z.string().optional(),
  id_categoria: z.coerce.number().min(1, 'Selecciona una categoria'),
  prioridad: z.enum(['baja', 'media', 'alta', 'critica']),
  sede: z.string().min(3, 'Indica la sede'),
  equipo_afectado: z.string().min(3, 'Indica el equipo o recurso afectado'),
  descripcion: z.string().min(10, 'Describe el problema con al menos 10 caracteres'),
  adjunto_url: z.string().optional(),
});

function normalizarClientes(rawData) {
  const lista = Array.isArray(rawData) ? rawData : rawData?.data;
  if (!Array.isArray(lista) || lista.length === 0) return null;

  return lista
    .map((item) => {
      const id = item.id_cliente ?? item.id ?? item.id_usuario;
      const nombre =
        item.nombre_comercial ||
        item.razon_social ||
        item.nombre_completo ||
        item.nombre ||
        (id ? `Cliente #${id}` : null);
      return id ? { id_cliente: Number(id), nombre } : null;
    })
    .filter(Boolean);
}

export default function NuevaSolicitudPage() {
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const [categorias, setCategorias] = useState(CATEGORIAS_FALLBACK);
  const [clientes, setClientes] = useState(CLIENTES_FALLBACK);
  const [errorMsg, setErrorMsg] = useState('');

  const esRolOperativo = usuario && usuario.rol !== 'cliente';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      id_cliente: '1',
      prioridad: 'media',
      id_categoria: 1,
    },
  });

  useEffect(() => {
    let active = true;
    api
      .get('/catalogos/categorias', { params: { activo: 1 } })
      .then(({ data }) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setCategorias(data);
        }
      })
      .catch(() => {
        // Mantiene catálogo base si aún no está disponible
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!esRolOperativo) return;
    let active = true;

    api
      .get('/catalogos/clientes', { params: { activo: 1 } })
      .then(({ data }) => {
        const normalizados = normalizarClientes(data);
        if (active && normalizados) {
          setClientes(normalizados);
        }
      })
      .catch(() => {
        // Si el endpoint no existe en este entorno, conserva CLIENTES_FALLBACK
      });

    return () => {
      active = false;
    };
  }, [esRolOperativo]);

  async function onSubmit(values) {
    setErrorMsg('');
    try {
      const payload = {
        ...values,
        ...(esRolOperativo && values.id_cliente
          ? { id_cliente: Number(values.id_cliente) }
          : {}),
      };
      await solicitudesApi.crear(payload);
      navigate('/solicitudes');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'No se pudo registrar la solicitud.');
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <h2>Registrar Nueva Solicitud</h2>
        <Link className="btn-secondary" to="/solicitudes">
          Volver a solicitudes
        </Link>
      </div>

      <form className="card form-grid" onSubmit={handleSubmit(onSubmit)}>
        {errorMsg && <div className="alert-error full-width">{errorMsg}</div>}

        {esRolOperativo && (
          <label>
            Cliente solicitante
            <select {...register('id_cliente')}>
              {clientes.map((cli) => (
                <option key={cli.id_cliente} value={String(cli.id_cliente)}>
                  {cli.id_cliente} - {cli.nombre}
                </option>
              ))}
            </select>
            <small className="field-hint">
              Selecciona la empresa o cuenta cliente a nombre de quien se registra el ticket.
            </small>
          </label>
        )}

        <label>
          Categoria de servicio
          <select {...register('id_categoria')}>
            {categorias.map((cat) => (
              <option key={cat.id_categoria} value={cat.id_categoria}>
                {cat.id_categoria} - {cat.nombre}
              </option>
            ))}
          </select>
          {errors.id_categoria && <small className="field-error">{errors.id_categoria.message}</small>}
        </label>

        <label>
          Prioridad solicitada
          <select {...register('prioridad')}>
            <option value="baja">baja</option>
            <option value="media">media</option>
            <option value="alta">alta</option>
            <option value="critica">critica</option>
          </select>
        </label>

        <label>
          Sede
          <input type="text" {...register('sede')} placeholder="Matriz Norte - Guayaquil" />
          {errors.sede && <small className="field-error">{errors.sede.message}</small>}
        </label>

        <label>
          Equipo o recurso afectado
          <input type="text" {...register('equipo_afectado')} placeholder="Switch core / Aire split" />
          {errors.equipo_afectado && <small className="field-error">{errors.equipo_afectado.message}</small>}
        </label>

        <label>
          URL de adjunto (opcional)
          <input type="text" {...register('adjunto_url')} placeholder="https://..." />
        </label>

        <label className="full-width">
          Descripcion detallada
          <textarea
            rows={4}
            {...register('descripcion')}
            placeholder="Describe la falla y su impacto..."
          />
          {errors.descripcion && <small className="field-error">{errors.descripcion.message}</small>}
        </label>

        <div className="full-width form-actions-bar">
          <Link className="btn-secondary" to="/solicitudes">
            Cancelar
          </Link>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Registrando...' : 'Enviar solicitud'}
          </button>
        </div>
      </form>
    </div>
  );
}