// Aplicación Express principal
// Arquitectura modular por dominios: Auth, Usuarios, Pagos, Servicios, Reservas, Publicaciones, Auditoría
// Pensado para Secure by Design e ISO/IEC 27034

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

// Middlewares de seguridad y utilidad
const { securityHeaders, secureCors, requireHttps } = require('./middlewares/securityHeaders');
const { errorHandler, notFoundHandler } = require('./middlewares/errorHandler');
const { attachRequestId } = require('./middlewares/attachRequestId');
const { sanitizeInputs, limitArraySize } = require('./middlewares/validateRequest');

// Rutas por módulo
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/users.routes');
const paymentRoutes = require('./modules/payments/payments.routes');
const serviceRoutes = require('./modules/services/services.routes');
const reservationRoutes = require('./modules/reservations/reservations.routes');
const publicationRoutes = require('./modules/publications/publications.routes');
const auditRoutes = require('./modules/audit/audit.routes');

const app = express();

// 1. Identificación de Request (Lo primero para tracking)
app.use(attachRequestId);

// 2. Enforcement de HTTPS en producción
// En producción, Nginx termina TLS y envía X-Forwarded-Proto
// Este middleware rechaza requests HTTP como defensa en profundidad
app.use(requireHttps);

// 3. Seguridad Básica de Headers (Helmet + Custom)
app.use(helmet());
app.use(securityHeaders);

// 3. Configuración CORS Segura
// Obtener orígenes permitidos desde variable de entorno
const allowedOrigins = (process.env.CORS_ORIGINS || '*')
  .split(',')
  .map(origin => origin.trim());

if (process.env.NODE_ENV === 'production') {
  app.use(secureCors(allowedOrigins));
} else {
  // En desarrollo permitir más flexibilidad pero con credenciales
  app.use(cors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: [
      'X-Frame-Options',
      'X-Content-Type-Options',
      'Strict-Transport-Security',
      'Content-Security-Policy',
      'X-XSS-Protection',
    ],
  }));
}

// 4. Parsers y Sanitización
app.use(express.json({ limit: '1mb' })); // Limitar tamaño de body para prevenir DoS
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(limitArraySize(100)); // Limitar tamaño de arrays
app.use(sanitizeInputs); // Sanitizar inputs globalmente

// 5. Logging
app.use(morgan('combined'));

// 6. Rate Limiting General
// Aplicar a todas las rutas para prevenir abuso
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000, // 15 minutos
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100, // Límite por IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes, por favor intente más tarde.' },
});
app.use('/api', globalLimiter);

// 7. Rate Limiting Estricto para Auth
const authLimiter = rateLimit({
  windowMs: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 10) || 20, // Más estricto para login/registro
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de autenticación, por favor intente más tarde.' },
});

// 8. Definición de Rutas
// Rutas públicas / auth
app.use('/api/auth', authLimiter, authRoutes);

// Rutas protegidas por módulo (cada router aplica JWT + RBAC internamente)
app.use('/api/users', userRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/publications', publicationRoutes);
app.use('/api/audit', auditRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV
  });
});

// 9. Manejo de Errores (Siempre al final)
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

