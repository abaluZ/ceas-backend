// =====================================================
// CONFIGURACIÓN DE CONEXIÓN A POSTGRESQL
// Diseño Secure by Design - ISO/IEC 27034
// Pensado para integrarse con RLS y auditoría definidos en la BD
// =====================================================

const { Pool } = require('pg');

// Si DATABASE_URL está definida (Railway/producción), usarla directamente.
// Si no, requerir DB_PASSWORD explícita (desarrollo local).
if (!process.env.DATABASE_URL && !process.env.DB_PASSWORD) {
  console.error('❌ FATAL: DB_PASSWORD no configurada en variables de entorno');
  process.exit(1);
}

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
        max: 20,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT, 10) || 5432,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || 'app_movil_segura',
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
        max: 20,
      }
);

// Manejo de errores de conexión
pool.on('error', (err) => {
  console.error('❌ Error inesperado en el pool de PostgreSQL:', err);
  console.error('   Verifica que PostgreSQL esté corriendo y la base de datos exista');
});

// Test de conexión al iniciar
pool.query('SELECT NOW()', (err) => {
  if (err) {
    console.error('❌ Error conectando a PostgreSQL:', err.message);
  } else {
    console.log('✅ Conexión a PostgreSQL establecida');
  }
});

module.exports = { pool };
