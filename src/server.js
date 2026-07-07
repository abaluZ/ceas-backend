// =====================================================
// PUNTO DE ENTRADA DEL SERVIDOR HTTP
// Diseño Secure by Design - ISO/IEC 27034
// Separado de app.js para facilitar pruebas y despliegue en Docker
// =====================================================

require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initRedis, closeRedis } = require('./config/redis');
const crypto = require('crypto');

// =====================================================
// VALIDACIÓN DE VARIABLES DE ENTORNO CRÍTICAS
// Fail-fast: el servidor NO arranca si faltan secretos
// =====================================================

const requiredEnvVars = [
  { name: 'JWT_ACCESS_SECRET', minLength: 32, description: 'Secret para access tokens JWT' },
  { name: 'JWT_REFRESH_SECRET', minLength: 32, description: 'Secret para refresh tokens JWT' },
  { name: 'ENCRYPTION_KEY', minLength: 32, description: 'Clave de encriptación AES-256' },
  // DB_PASSWORD solo requerida si no se usa DATABASE_URL
  ...(process.env.DATABASE_URL ? [] : [{ name: 'DB_PASSWORD', minLength: 8, description: 'Contraseña de base de datos' }]),
];

const missingVars = [];
const weakVars = [];

requiredEnvVars.forEach(({ name, minLength, description }) => {
  const value = process.env[name];
  if (!value) {
    missingVars.push(`  - ${name}: ${description}`);
    return;
  }
  if (value.length < minLength) {
    weakVars.push(`  - ${name}: tiene ${value.length} caracteres, mínimo requerido ${minLength}`);
  }
});

if (missingVars.length > 0) {
  console.error('❌ FATAL: Variables de entorno requeridas no configuradas:');
  missingVars.forEach(v => console.error(v));
  console.error('\n   Genera secretos seguros con: openssl rand -hex 32');
  console.error('   Configúralos en el archivo .env\n');
  process.exit(1);
}

if (weakVars.length > 0) {
  console.warn('⚠️  ADVERTENCIA: Variables de entorno con longitud insuficiente:');
  weakVars.forEach(v => console.warn(v));
  console.warn('   Genera secretos más fuertes con: openssl rand -hex 32\n');
}

// Verificar que JWT_ACCESS_SECRET y JWT_REFRESH_SECRET sean diferentes
if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
  console.error('❌ FATAL: JWT_ACCESS_SECRET y JWT_REFRESH_SECRET deben ser diferentes');
  process.exit(1);
}

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // Inicializar Redis (no bloqueante, el servicio funciona sin él)
    await initRedis();

    const server = http.createServer(app);

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Error: El puerto ${PORT} ya está en uso.`);
        console.error(`   Detén el proceso que está usando el puerto o cambia el puerto en .env`);
        console.error(`   Para encontrar el proceso: netstat -ano | findstr :${PORT}`);
        process.exit(1);
      } else {
        console.error('❌ Error del servidor:', err);
        process.exit(1);
      }
    });

    server.listen(PORT, () => {
      // En producción, usar un logger estructurado
      console.log(`✅ API segura escuchando en puerto ${PORT}`);
      console.log(`   Ambiente: ${process.env.NODE_ENV}`);
      console.log(`   Base de datos: ${process.env.DB_NAME || 'app_movil_segura'}`);
    });
  } catch (error) {
    console.error('❌ Error iniciando servidor:', error);
    process.exit(1);
  }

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

