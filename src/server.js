// Punto de entrada del servidor HTTP
// Separado de app.js para facilitar pruebas y despliegue en Docker

require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initRedis, closeRedis } = require('./config/redis');

const PORT = process.env.PORT || 3000;

async function startServer() {
  // Inicializar Redis (no bloqueante, el servicio funciona sin él)
  await initRedis();

  const server = http.createServer(app);

  server.listen(PORT, () => {
    // En producción, usar un logger estructurado
    console.log(`API segura escuchando en puerto ${PORT}`);
    console.log(`Ambiente: ${process.env.NODE_ENV}`);
  });

  // Manejo de cierre graceful
  process.on('SIGTERM', async () => {
    console.log('SIGTERM recibido. Cerrando servidor...');
    server.close(async () => {
      console.log('Servidor HTTP cerrado.');
      await closeRedis();
      process.exit(0);
    });
  });

  process.on('SIGINT', async () => {
    console.log('SIGINT recibido. Cerrando servidor...');
    server.close(async () => {
      console.log('Servidor HTTP cerrado.');
      await closeRedis();
      process.exit(0);
    });
  });
}

startServer();

module.exports = app;

