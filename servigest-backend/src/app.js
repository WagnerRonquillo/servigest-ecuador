const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const authRoutes = require('./routes/auth.routes');
const usuarioRoutes = require('./routes/usuario.routes');
const solicitudRoutes = require('./routes/solicitud.routes');
const notificacionRoutes = require('./routes/notificacion.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const { setupSwagger } = require('./docs/swagger');
const errorHandler = require('./middlewares/error.middleware');
const catalogoRoutes = require('./routes/catalogo.routes');

const app = express();

function resolveCorsOrigin() {
  if (!process.env.FRONTEND_URL || process.env.FRONTEND_URL.trim() === '*') {
    return '*';
  }
  const origins = process.env.FRONTEND_URL
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : '*';
}

app.use(helmet());
app.use(
  cors({
    origin: resolveCorsOrigin(),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'servigest-backend' });
});

app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuarioRoutes);
app.use('/api/solicitudes', solicitudRoutes);
app.use('/api/notificaciones', notificacionRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/catalogos', catalogoRoutes);

setupSwagger(app);

app.use((req, res) => {
  return res.status(404).json({ message: 'Ruta no encontrada.' });
});

app.use(errorHandler);

module.exports = app;