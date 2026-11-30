require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const { pool, testConnection } = require('./src/config/db');
const { initSocket } = require('./src/config/socket');

const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;

async function startServer() {
  try {
    await testConnection();
    const server = http.createServer(app);
    initSocket(server);

    server.listen(PORT, () => {
      console.log(`Servidor HTTP y WebSocket ejecutandose en http://localhost:${PORT}`);
      console.log(`Documentacion Swagger disponible en http://localhost:${PORT}/api/docs`);
    });

    const shutdown = async (signal) => {
      console.log(`Recibida senal ${signal}. Cerrando servidor...`);
      server.close(async () => {
        try {
          await pool.end();
        } catch (poolErr) {
          console.error('Error al cerrar el pool de MySQL:', poolErr.message);
        }
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('No se pudo iniciar el servidor:', err.message);
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason) => {
  console.error('Promesa rechazada no manejada:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Excepcion no capturada:', err);
  process.exit(1);
});

startServer();