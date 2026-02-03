// =====================================================
// CLASES DE ERROR PERSONALIZADAS
// Diseño Secure by Design - ISO/IEC 27034
// =====================================================

/**
 * Clase base para errores de la aplicación
 */
class AppError extends Error {
    constructor(message, statusCode = 500, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.timestamp = new Date().toISOString();

        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * Error de validación (400 Bad Request)
 */
class ValidationError extends AppError {
    constructor(message, errors = []) {
        super(message, 400);
        this.errors = errors;
        this.name = 'ValidationError';
    }
}

/**
 * Error de autenticación (401 Unauthorized)
 */
class AuthenticationError extends AppError {
    constructor(message = 'No autenticado') {
        super(message, 401);
        this.name = 'AuthenticationError';
    }
}

/**
 * Error de autorización (403 Forbidden)
 */
class AuthorizationError extends AppError {
    constructor(message = 'Acceso denegado') {
        super(message, 403);
        this.name = 'AuthorizationError';
    }
}

/**
 * Error de recurso no encontrado (404 Not Found)
 */
class NotFoundError extends AppError {
    constructor(message = 'Recurso no encontrado') {
        super(message, 404);
        this.name = 'NotFoundError';
    }
}

/**
 * Error de conflicto (409 Conflict)
 */
class ConflictError extends AppError {
    constructor(message = 'Conflicto con el estado actual del recurso') {
        super(message, 409);
        this.name = 'ConflictError';
    }
}

/**
 * Error de límite de tasa excedido (429 Too Many Requests)
 */
class RateLimitError extends AppError {
    constructor(message = 'Demasiadas solicitudes, intente más tarde') {
        super(message, 429);
        this.name = 'RateLimitError';
    }
}

/**
 * Error de token revocado (401 Unauthorized)
 */
class TokenRevokedError extends AuthenticationError {
    constructor(message = 'Token revocado') {
        super(message);
        this.name = 'TokenRevokedError';
    }
}

/**
 * Error de token expirado (401 Unauthorized)
 */
class TokenExpiredError extends AuthenticationError {
    constructor(message = 'Token expirado') {
        super(message);
        this.name = 'TokenExpiredError';
    }
}

module.exports = {
    AppError,
    ValidationError,
    AuthenticationError,
    AuthorizationError,
    NotFoundError,
    ConflictError,
    RateLimitError,
    TokenRevokedError,
    TokenExpiredError,
};
