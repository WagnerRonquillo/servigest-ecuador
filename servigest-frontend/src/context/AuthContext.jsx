import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('servigest_token'));
  const [usuario, setUsuario] = useState(() => {
    const raw = localStorage.getItem('servigest_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!token) {
      setSocket((prev) => {
        if (prev) prev.disconnect();
        return null;
      });
      return;
    }

    const newSocket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000', {
      auth: { token },
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token]);

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('servigest_token', data.token);
    localStorage.setItem('servigest_user', JSON.stringify(data.usuario));
    setToken(data.token);
    setUsuario(data.usuario);
    return data.usuario;
  }

  async function logout() {
    try {
      if (token) {
        await api.post('/auth/logout');
      }
    } catch {
      // Si el token ya expiró o fue revocado, limpiamos la sesión local igualmente
    } finally {
      localStorage.removeItem('servigest_token');
      localStorage.removeItem('servigest_user');
      setToken(null);
      setUsuario(null);
      setSocket(null);
    }
  }

  const value = useMemo(
    () => ({ token, usuario, socket, login, logout, isAuthenticated: Boolean(token && usuario) }),
    [token, usuario, socket]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}