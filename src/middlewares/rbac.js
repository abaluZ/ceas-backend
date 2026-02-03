// =====================================================
// MIDDLEWARE DE AUTORIZACIÓN BASADO EN ROLES (RBAC)
// Diseño Secure by Design - ISO/IEC 27034
// Aplica principio de mínimo privilegio a nivel de rutas
// =====================================================

const { pool } = require('../config/db');
const { AuthenticationError, AuthorizationError } = require('./errors');

/**
 * Middleware para verificar que el usuario tiene uno de los roles requeridos
 * @param {string[]} requiredRoles - Array de roles permitidos
 * @returns {Function} - Middleware function
 */
function requireRole(requiredRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      console.warn(`[RBAC][${req.id}] Usuario no autenticado`);
      throw new AuthenticationError('No autenticado');
    }

    const userRoles = req.user.roles || [];
    const hasRole = userRoles.some((role) => requiredRoles.includes(role));

    if (!hasRole) {
      console.warn(`[RBAC][${req.id}] Acceso denegado:`, {
        userId: req.user.id,
        userRoles,
        requiredRoles,
        path: req.path,
        method: req.method,
      });
      throw new AuthorizationError('Acceso denegado');
    }

    console.info(`[RBAC][${req.id}] Autorización exitosa:`, {
      userId: req.user.id,
      role: userRoles.find((role) => requiredRoles.includes(role)),
    });

    return next();
  };
}

/**
 * Middleware para verificar que el usuario tiene un permiso específico
 * @param {string} recurso - Recurso (ej: 'usuarios', 'pagos')
 * @param {string} accion - Acción (ej: 'crear', 'leer', 'actualizar', 'eliminar')
 * @returns {Function} - Middleware function
 */
function requirePermission(recurso, accion) {
  return async (req, res, next) => {
    if (!req.user) {
      console.warn(`[RBAC][${req.id}] Usuario no autenticado`);
      throw new AuthenticationError('No autenticado');
    }

    try {
      // Verificar si el usuario tiene el permiso requerido
      const result = await pool.query(
        `SELECT EXISTS (
          SELECT 1 
          FROM v_permisos_usuarios 
          WHERE usuario_id = $1 
            AND recurso = $2 
            AND accion = $3
        ) as tiene_permiso`,
        [req.user.id, recurso, accion]
      );

      const tienePermiso = result.rows[0]?.tiene_permiso || false;

      if (!tienePermiso) {
        console.warn(`[RBAC][${req.id}] Permiso denegado:`, {
          userId: req.user.id,
          recurso,
          accion,
          path: req.path,
          method: req.method,
        });
        throw new AuthorizationError('Acceso denegado');
      }

      console.info(`[RBAC][${req.id}] Permiso concedido:`, {
        userId: req.user.id,
        permiso: `${recurso}:${accion}`,
      });

      return next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        throw error;
      }
      console.error(`[RBAC][${req.id}] Error verificando permiso:`, error);
      throw new AuthorizationError('Error de autorización');
    }
  };
}

/**
 * Middleware para verificar que el usuario es dueño del recurso o es administrador
 * @param {string} resourceIdParam - Nombre del parámetro que contiene el ID del recurso (default: 'id')
 * @param {string} resourceTable - Nombre de la tabla del recurso
 * @param {string} ownerField - Campo que contiene el ID del dueño (default: 'usuario_id')
 * @returns {Function} - Middleware function
 */
function requireOwnership(
  resourceIdParam = 'id',
  resourceTable,
  ownerField = 'usuario_id'
) {
  return async (req, res, next) => {
    if (!req.user) {
      console.warn(`[RBAC][${req.id}] Usuario no autenticado`);
      throw new AuthenticationError('No autenticado');
    }

    const resourceId = req.params[resourceIdParam];

    if (!resourceId) {
      console.warn(`[RBAC][${req.id}] ID de recurso no proporcionado`);
      throw new AuthorizationError('ID de recurso no proporcionado');
    }

    try {
      // Verificar si el usuario es administrador
      const isAdmin = req.user.roles.some((role) =>
        ['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO', 'ADMINISTRADOR_DEPORTIVO',
          'ADMINISTRADOR_HOTEL_SALONES', 'ADMINISTRADOR_COMEDORES'].includes(role)
      );

      if (isAdmin) {
        console.info(`[RBAC][${req.id}] Acceso concedido (admin):`, {
          userId: req.user.id,
          resourceId,
        });
        return next();
      }

      // Verificar ownership
      const result = await pool.query(
        `SELECT ${ownerField} FROM ${resourceTable} WHERE id = $1 AND deleted_at IS NULL`,
        [resourceId]
      );

      if (result.rows.length === 0) {
        console.warn(`[RBAC][${req.id}] Recurso no encontrado:`, {
          resourceId,
          table: resourceTable,
        });
        throw new AuthorizationError('Recurso no encontrado');
      }

      const ownerId = result.rows[0][ownerField];

      if (ownerId !== req.user.id) {
        console.warn(`[RBAC][${req.id}] No es dueño del recurso:`, {
          userId: req.user.id,
          ownerId,
          resourceId,
        });
        throw new AuthorizationError('Acceso denegado');
      }

      console.info(`[RBAC][${req.id}] Acceso concedido (owner):`, {
        userId: req.user.id,
        resourceId,
      });

      return next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        throw error;
      }
      console.error(`[RBAC][${req.id}] Error verificando ownership:`, error);
      throw new AuthorizationError('Error de autorización');
    }
  };
}

/**
 * Middleware para verificar que el usuario cumple con CUALQUIERA de las condiciones
 * (OR lógico entre roles, permisos, ownership)
 * @param {Object} options - Opciones de autorización
 * @param {string[]} options.roles - Roles permitidos
 * @param {Object} options.permission - Permiso requerido { recurso, accion }
 * @param {Object} options.ownership - Verificación de ownership { table, field, param }
 * @returns {Function} - Middleware function
 */
function requireAny(options = {}) {
  return async (req, res, next) => {
    if (!req.user) {
      throw new AuthenticationError('No autenticado');
    }

    const checks = [];

    // Check roles
    if (options.roles && options.roles.length > 0) {
      const hasRole = req.user.roles.some((role) => options.roles.includes(role));
      checks.push(hasRole);
    }

    // Check permission
    if (options.permission) {
      try {
        const result = await pool.query(
          `SELECT EXISTS (
            SELECT 1 FROM v_permisos_usuarios 
            WHERE usuario_id = $1 AND recurso = $2 AND accion = $3
          ) as tiene_permiso`,
          [req.user.id, options.permission.recurso, options.permission.accion]
        );
        checks.push(result.rows[0]?.tiene_permiso || false);
      } catch (error) {
        checks.push(false);
      }
    }

    // Check ownership
    if (options.ownership) {
      const { table, field = 'usuario_id', param = 'id' } = options.ownership;
      const resourceId = req.params[param];

      if (resourceId) {
        try {
          const result = await pool.query(
            `SELECT ${field} FROM ${table} WHERE id = $1 AND deleted_at IS NULL`,
            [resourceId]
          );
          const isOwner = result.rows[0]?.[field] === req.user.id;
          checks.push(isOwner);
        } catch (error) {
          checks.push(false);
        }
      }
    }

    // Si alguna verificación pasó, permitir acceso
    if (checks.some((check) => check === true)) {
      return next();
    }

    console.warn(`[RBAC][${req.id}] Todas las verificaciones fallaron:`, {
      userId: req.user.id,
      options,
    });
    throw new AuthorizationError('Acceso denegado');
  };
}

module.exports = {
  requireRole,
  requirePermission,
  requireOwnership,
  requireAny,
};

