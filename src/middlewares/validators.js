// =====================================================
// VALIDADORES COMUNES REUTILIZABLES
// Diseño Secure by Design - ISO/IEC 27034
// Validaciones y sanitizaciones para express-validator
// =====================================================

const { body, param, query } = require('express-validator');

/**
 * Validador de UUID
 */
const uuidValidator = (field = 'id') => {
    return param(field)
        .isUUID(4)
        .withMessage(`${field} debe ser un UUID válido`);
};

/**
 * Validador de email
 */
const emailValidator = (field = 'email') => {
    return body(field)
        .isEmail()
        .withMessage('Email inválido')
        .trim()
        .customSanitizer((value) => value.toLowerCase())
        .isLength({ max: 255 })
        .withMessage('Email demasiado largo');
};

/**
 * Validador de contraseña segura
 * Requisitos:
 * - Mínimo 8 caracteres
 * - Máximo 72 caracteres (límite de bcrypt)
 * - Al menos una mayúscula
 * - Al menos una minúscula
 * - Al menos un número
 * - Al menos un carácter especial
 */
const passwordValidator = (field = 'password') => {
    return body(field)
        .isString()
        .withMessage('La contraseña debe ser un string')
        .isLength({ min: 8, max: 72 })
        .withMessage('La contraseña debe tener entre 8 y 72 caracteres')
        .matches(/[A-Z]/)
        .withMessage('La contraseña debe contener al menos una mayúscula')
        .matches(/[a-z]/)
        .withMessage('La contraseña debe contener al menos una minúscula')
        .matches(/[0-9]/)
        .withMessage('La contraseña debe contener al menos un número')
        .matches(/[!@#$%^&*(),.?":{}|<>]/)
        .withMessage('La contraseña debe contener al menos un carácter especial');
};

/**
 * Validador de nombre (nombre, apellido, etc.)
 */
const nameValidator = (field) => {
    return body(field)
        .isString()
        .withMessage(`${field} debe ser un string`)
        .trim()
        .notEmpty()
        .withMessage(`${field} no puede estar vacío`)
        .isLength({ min: 2, max: 100 })
        .withMessage(`${field} debe tener entre 2 y 100 caracteres`)
        .matches(/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/)
        .withMessage(`${field} solo puede contener letras y espacios`);
};

/**
 * Validador de teléfono
 */
const phoneValidator = (field = 'telefono', required = false) => {
    const validator = body(field)
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage('Teléfono debe ser un string')
        .trim()
        .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/)
        .withMessage('Formato de teléfono inválido')
        .isLength({ max: 20 })
        .withMessage('Teléfono demasiado largo');

    if (required) {
        return validator.notEmpty().withMessage('Teléfono es requerido');
    }

    return validator;
};

/**
 * Validador de fecha (ISO 8601)
 */
const dateValidator = (field, options = {}) => {
    const { required = false, futureOnly = false, pastOnly = false } = options;

    let validator = body(field);

    if (!required) {
        validator = validator.optional({ nullable: true, checkFalsy: true });
    }

    validator = validator
        .isISO8601()
        .withMessage(`${field} debe ser una fecha válida (ISO 8601)`)
        .toDate();

    if (futureOnly) {
        validator = validator.custom((value) => {
            if (new Date(value) <= new Date()) {
                throw new Error(`${field} debe ser una fecha futura`);
            }
            return true;
        });
    }

    if (pastOnly) {
        validator = validator.custom((value) => {
            if (new Date(value) >= new Date()) {
                throw new Error(`${field} debe ser una fecha pasada`);
            }
            return true;
        });
    }

    return validator;
};

/**
 * Validador de número decimal positivo
 */
const positiveDecimalValidator = (field, options = {}) => {
    const { min = 0, max = 999999999.99 } = options;

    return body(field)
        .isFloat({ min, max })
        .withMessage(`${field} debe ser un número entre ${min} y ${max}`)
        .toFloat();
};

/**
 * Validador de número entero positivo
 */
const positiveIntValidator = (field, options = {}) => {
    const { min = 1, max = 2147483647 } = options;

    return body(field)
        .isInt({ min, max })
        .withMessage(`${field} debe ser un número entero entre ${min} y ${max}`)
        .toInt();
};

/**
 * Validador de enum
 */
const enumValidator = (field, allowedValues) => {
    return body(field)
        .isIn(allowedValues)
        .withMessage(`${field} debe ser uno de: ${allowedValues.join(', ')}`);
};

/**
 * Validador de booleano
 */
const booleanValidator = (field, required = false) => {
    let validator = body(field);

    if (!required) {
        validator = validator.optional({ nullable: true });
    }

    return validator
        .isBoolean()
        .withMessage(`${field} debe ser un booleano`)
        .toBoolean();
};

/**
 * Validador de texto largo (descripción, notas, etc.)
 */
const textValidator = (field, options = {}) => {
    const { required = false, min = 0, max = 5000 } = options;

    let validator = body(field);

    if (!required) {
        validator = validator.optional({ nullable: true, checkFalsy: true });
    }

    return validator
        .isString()
        .withMessage(`${field} debe ser un string`)
        .trim()
        .isLength({ min, max })
        .withMessage(`${field} debe tener entre ${min} y ${max} caracteres`);
};

/**
 * Validador de URL
 */
const urlValidator = (field, required = false) => {
    let validator = body(field);

    if (!required) {
        validator = validator.optional({ nullable: true, checkFalsy: true });
    }

    return validator
        .isURL({ protocols: ['http', 'https'], require_protocol: true })
        .withMessage(`${field} debe ser una URL válida (http/https)`);
};

/**
 * Validador de paginación
 */
const paginationValidators = () => {
    return [
        query('page')
            .optional()
            .isInt({ min: 1 })
            .withMessage('page debe ser un número entero mayor a 0')
            .toInt(),
        query('limit')
            .optional()
            .isInt({ min: 1, max: 100 })
            .withMessage('limit debe ser un número entero entre 1 y 100')
            .toInt(),
    ];
};

/**
 * Validador de ordenamiento
 */
const sortValidators = (allowedFields = []) => {
    return [
        query('sortBy')
            .optional()
            .isIn(allowedFields)
            .withMessage(`sortBy debe ser uno de: ${allowedFields.join(', ')}`),
        query('sortOrder')
            .optional()
            .isIn(['asc', 'desc'])
            .withMessage('sortOrder debe ser asc o desc'),
    ];
};

module.exports = {
    uuidValidator,
    emailValidator,
    passwordValidator,
    nameValidator,
    phoneValidator,
    dateValidator,
    positiveDecimalValidator,
    positiveIntValidator,
    enumValidator,
    booleanValidator,
    textValidator,
    urlValidator,
    paginationValidators,
    sortValidators,
};
