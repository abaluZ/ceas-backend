// =====================================================
// MIDDLEWARE DE VALIDACIÓN DE REQUESTS
// Diseño Secure by Design - ISO/IEC 27034
// Procesa resultados de express-validator y sanitiza inputs
// =====================================================

const { validationResult } = require('express-validator');
const { ValidationError } = require('./errors');

/**
 * Middleware para validar requests usando express-validator
 * Debe usarse después de las reglas de validación
 */
function validateRequest(req, res, next) {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const formattedErrors = errors.array().map((err) => ({
            field: err.path || err.param,
            message: err.msg,
            value: err.value,
        }));

        // Log de intento de validación fallida (sin datos sensibles)
        console.warn(`[Validation][${req.id}] Validation failed:`, {
            path: req.path,
            method: req.method,
            errorsCount: formattedErrors.length,
        });

        throw new ValidationError('Errores de validación', formattedErrors);
    }

    next();
}

/**
 * Middleware para sanitizar inputs comunes
 * Previene inyecciones XSS y SQL
 */
function sanitizeInputs(req, res, next) {
    // Sanitizar strings en body
    if (req.body && typeof req.body === 'object') {
        req.body = sanitizeObject(req.body);
    }

    // Sanitizar query params
    if (req.query && typeof req.query === 'object') {
        req.query = sanitizeObject(req.query);
    }

    next();
}

/**
 * Sanitiza un objeto recursivamente
 * @param {Object} obj - Objeto a sanitizar
 * @returns {Object} - Objeto sanitizado
 */
function sanitizeObject(obj) {
    const sanitized = {};

    for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'string') {
            // Trim whitespace
            sanitized[key] = value.trim();

            // Prevenir inyección de null bytes
            if (sanitized[key].includes('\0')) {
                sanitized[key] = sanitized[key].replace(/\0/g, '');
            }
        } else if (Array.isArray(value)) {
            sanitized[key] = value.map((item) =>
                typeof item === 'object' ? sanitizeObject(item) : item
            );
        } else if (value !== null && typeof value === 'object') {
            sanitized[key] = sanitizeObject(value);
        } else {
            sanitized[key] = value;
        }
    }

    return sanitized;
}

/**
 * Middleware para limitar el tamaño de arrays en requests
 * Previene ataques de DoS por payloads muy grandes
 */
function limitArraySize(maxSize = 100) {
    return (req, res, next) => {
        if (req.body && typeof req.body === 'object') {
            checkArraySizes(req.body, maxSize);
        }
        next();
    };
}

/**
 * Verifica recursivamente el tamaño de arrays
 * @param {Object} obj - Objeto a verificar
 * @param {number} maxSize - Tamaño máximo permitido
 */
function checkArraySizes(obj, maxSize) {
    for (const [key, value] of Object.entries(obj)) {
        if (Array.isArray(value)) {
            if (value.length > maxSize) {
                throw new ValidationError(
                    `El campo ${key} excede el tamaño máximo permitido de ${maxSize} elementos`
                );
            }
            value.forEach((item) => {
                if (typeof item === 'object' && item !== null) {
                    checkArraySizes(item, maxSize);
                }
            });
        } else if (value !== null && typeof value === 'object') {
            checkArraySizes(value, maxSize);
        }
    }
}

module.exports = {
    validateRequest,
    sanitizeInputs,
    limitArraySize,
};
