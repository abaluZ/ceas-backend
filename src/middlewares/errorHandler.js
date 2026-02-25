// =====================================================
// MANEJO CENTRALIZADO DE ERRORES
// Diseño Secure by Design - ISO/IEC 27034
// Evita fuga de información sensible al cliente
// =====================================================

const { AppError } = require('./errors');

/**
 * Handler para rutas no encontradas (404)
 */
function notFoundHandler(req, res, next) {
  console.warn(`[404][${req.id}] Ruta no encontrada:`, {
    path: req.path,
    method: req.method,
    ip: req.ip,
  });

  res.status(404).json({
    error: 'Recurso no encontrado',
    path: req.path,
    requestId: req.id,
  });
}

/**
 * Handler centralizado de errores
 * Procesa errores operacionales y de programación
 */
function errorHandler(err, req, res, next) {
  // Log del error con contexto
  const errorLog = {
    requestId: req.id,
    path: req.path,
    method: req.method,
    userId: req.user?.id,
    error: {
      name: err.name,
      message: err.message,
      statusCode: err.statusCode,
      isOperational: err.isOperational,
    },
  };

  // Log según severidad
  if (err.statusCode >= 500) {
    console.error(`[Error][${req.id}]`, errorLog, err.stack);
  } else if (err.statusCode >= 400) {
    console.warn(`[Warning][${req.id}]`, errorLog);
  } else {
    console.info(`[Info][${req.id}]`, errorLog);
  }

  // Si es un error operacional conocido (AppError)
  if (err instanceof AppError && err.isOperational) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.errors && { errors: err.errors }), // Para ValidationError
      requestId: req.id,
      timestamp: err.timestamp,
    });
  }

  // Errores específicos de Express/Node
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Error de validación',
      details: err.message,
      requestId: req.id,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      error: 'Formato de datos inválido',
      requestId: req.id,
    });
  }

  if (err.code === '23505') {
    // PostgreSQL unique violation
    return res.status(409).json({
      error: 'El recurso ya existe',
      requestId: req.id,
    });
  }

  if (err.code === '23503') {
    // PostgreSQL foreign key violation
    return res.status(400).json({
      error: 'Referencia inválida',
      requestId: req.id,
    });
  }

  if (err.code === '23502') {
    // PostgreSQL not null violation
    return res.status(400).json({
      error: 'Campos requeridos faltantes',
      requestId: req.id,
    });
  }

  // Error de sintaxis JSON
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'JSON inválido en el cuerpo de la solicitud',
      requestId: req.id,
    });
  }

  // Payload demasiado grande
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Payload demasiado grande',
      requestId: req.id,
    });
  }

  // Errores de conexión a base de datos
  if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
    console.error(`[Critical][${req.id}] Error de conexión a base de datos:`, err.message);
    return res.status(503).json({
      error: 'Servicio temporalmente no disponible',
      requestId: req.id,
    });
  }

  if (err.code === '28P01' || err.code === '3D000') {
    // PostgreSQL authentication failed o database does not exist
    console.error(`[Critical][${req.id}] Error de autenticación o base de datos:`, err.message);
    return res.status(503).json({
      error: 'Error de configuración del servidor',
      requestId: req.id,
    });
  }

  // Error desconocido o de programación
  // NO revelar detalles al cliente por seguridad
  console.error(`[Critical][${req.id}] Error no manejado:`, {
    error: err,
    message: err.message,
    code: err.code,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });

  return res.status(500).json({
    error: 'Error interno del servidor',
    requestId: req.id,
  });
}

/**
 * Wrapper para funciones async en rutas
 * Captura errores y los pasa al error handler
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Handler para errores no capturados (último recurso)
 */
function uncaughtErrorHandler() {
  process.on('uncaughtException', (err) => {
    console.error('[FATAL] Uncaught Exception:', err);
    console.error(err.stack);

    // En producción, considerar cerrar el proceso gracefully
    // process.exit(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] Unhandled Rejection at:', promise, 'reason:', reason);

    // En producción, considerar cerrar el proceso gracefully
    // process.exit(1);
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
  asyncHandler,
  uncaughtErrorHandler,
};

