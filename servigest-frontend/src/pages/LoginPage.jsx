import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../context/AuthContext';

const loginSchema = z.object({
  email: z.string().email('Ingresa un correo valido'),
  password: z.string().min(6, 'La contrasena es obligatoria'),
});

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/solicitudes', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  async function onSubmit(values) {
    setErrorMsg('');
    try {
      await login(values.email, values.password);
      navigate('/solicitudes', { replace: true });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'No se pudo iniciar sesion.');
    }
  }

  return (
    <div className="auth-container">
      <form className="card auth-card" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="auth-header">
          <span className="auth-badge">Plataforma operativa</span>
          <h1>ServiGest Ecuador</h1>
          <p className="muted">Gestion operativa de solicitudes de servicio</p>
        </div>

        {errorMsg && <div className="alert-error">{errorMsg}</div>}

        <div className="auth-fields">
          <label htmlFor="login-email">
            Correo electronico
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              placeholder="coordinador@servigest.ec"
            />
            {errors.email && <small className="field-error">{errors.email.message}</small>}
          </label>

          <label htmlFor="login-password">
            Contrasena
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              placeholder="••••••••••••"
            />
            {errors.password && <small className="field-error">{errors.password.message}</small>}
          </label>
        </div>

        <button type="submit" className="btn-primary auth-submit-btn" disabled={isSubmitting}>
          {isSubmitting ? 'Ingresando...' : 'Iniciar sesion'}
        </button>
      </form>
    </div>
  );
}