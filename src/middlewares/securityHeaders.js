// =====================================================
// MIDDLEWARE PARA HEADERS DE SEGURIDAD
// Diseño Secure by Design - ISO/IEC 27034
// Refuerza cabeceras de seguridad adicionales a helmet
// =====================================================

/**
 * Middleware para configurar headers de seguridad adicionales
 * Complementa a helmet con configuraciones específicas
 */
function securityHeaders(req, res, next) {
  // Evitar que el backend sea embebido en iframes (protección contra clickjacking)
  res.setHeader('X-Frame-Options', 'DENY');

  // Evitar sniffing de tipo de contenido
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Habilitar protección XSS en navegadores antiguos
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Content Security Policy (CSP)
  // Política restrictiva para API - ajustar según necesidades
  const cspDirectives = [
    "default-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  res.setHeader('Content-Security-Policy', cspDirectives);

  // Referrer Policy - no enviar información del referrer
  res.setHeader('Referrer-Policy', 'no-referrer');

  // Permissions Policy (antes Feature Policy)
  // Deshabilitar características del navegador que no se usan
  const permissionsPolicy = [
    'geolocation=()',
    'microphone=()',
    'camera=()',
    'payment=()',
    'usb=()',
    'magnetometer=()',
    'gyroscope=()',
    'accelerometer=()',
  ].join(', ');
  res.setHeader('Permissions-Policy', permissionsPolicy);

  // Deshabilitar caché para endpoints sensibles
  // Esto previene que datos sensibles se almacenen en caché
  if (shouldDisableCache(req.path)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  } else {
    // Para recursos públicos, permitir caché limitado
    res.setHeader('Cache-Control', 'public, max-age=300'); // 5 minutos
  }

  // Strict-Transport-Security (HSTS)
  // Solo si se está usando HTTPS
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    // max-age=31536000 = 1 año
    // includeSubDomains: aplicar a todos los subdominios
    // preload: permitir inclusión en listas de preload de navegadores
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );
  }

  next();
}

/**
 * Determina si se debe deshabilitar el caché para una ruta
 * @param {string} path - Ruta del request
 * @returns {boolean}
 */
function shouldDisableCache(path) {
  const noCachePaths = [
    '/api/auth',
    '/api/users',
    '/api/payments',
    '/api/datos-medicos',
    '/api/certificados',
    '/api/audit',
  ];

  return noCachePaths.some((noCachePath) => path.startsWith(noCachePath));
}

/**
 * Middleware específico para CORS seguro
 * Configuración más restrictiva que el CORS genérico
 */
function secureCors(allowedOrigins = []) {
  return (req, res, next) => {
    const origin = req.headers.origin;

    // Si no hay orígenes permitidos, rechazar CORS
    if (allowedOrigins.length === 0) {
      return next();
    }

    // Verificar si el origen está permitido
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Origin, X-Requested-With, Content-Type, Accept, Authorization'
      );
      res.setHeader('Access-Control-Max-Age', '86400'); // 24 horas
    }

    // Manejar preflight requests
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    next();
  };
}

/**
 * =====================================================
 * MIDDLEWARE PARA FORZAR HTTPS EN PRODUCCIÓN
 * =====================================================
 * En producción, Nginx maneja TLS (TLSv1.2/1.3) y envía
 * el header X-Forwarded-Proto al backend.
 * Este middleware rechaza requests no cifrados como defensa en profundidad.
 */
function requireHttps(req, res, next) {
  // En desarrollo, permitir HTTP para facilitar pruebas locales
  if (process.env.NODE_ENV !== 'production') {
    return next();
  }

  // Verificar si la conexión es segura
  // req.secure: conexión TLS directa
  // x-forwarded-proto: TLS terminado en Nginx/Load Balancer
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';

  if (!isSecure) {
    // ⚠️ SEGURIDAD: Rechazar requests HTTP en producción
    // No redirigir (podría exponer datos en el redirect)
    return res.status(403).json({
      error: 'Se requiere HTTPS para acceder a esta API',
      code: 'HTTPS_REQUIRED',
    });
  }

  return next();
}

module.exports = {
  securityHeaders,
  secureCors,
  requireHttps,
};

