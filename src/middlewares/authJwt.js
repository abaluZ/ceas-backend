// =====================================================
// MIDDLEWARE DE AUTENTICACIÓN JWT
// Diseño Secure by Design - ISO/IEC 27034
// Valida access token, verifica blacklist, adjunta usuario al request
// =====================================================

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { pool } = require('../config/db');
const {
  AuthenticationError,
  TokenRevokedError,
  TokenExpiredError,
} = require('./errors');
const { isTokenBlacklisted: checkBlacklist } = require('./tokenBlacklist');

/**
 * Verifica si un token está en la blacklist
 * @param {string} jti - JWT ID
 * @returns {Promise<boolean>}
 */
async function isTokenBlacklisted(jti) {
  return await checkBlacklist(jti);
}

/**
 * Genera hash SHA-256 de un token
 * @param {string} token - Token JWT
 * @returns {string} - Hash hexadecimal
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Middleware de autenticación JWT
 * Valida token, verifica blacklist, y adjunta usuario al request
 */
async function authJwt(req, res, next) {
  const authHeader = req.headers.authorization;

  // Verificar que el header Authorization existe y tiene el formato correcto
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.warn(`[Auth][${req.id}] Token no proporcionado`);
    throw new AuthenticationError('Token no proporcionado');
  }

  const token = authHeader.split(' ')[1];

  // Verificar que el token no está vacío
  if (!token || token.trim() === '') {
    console.warn(`[Auth][${req.id}] Token vacío`);
    throw new AuthenticationError('Token inválido');
  }

  try {
    // Verificar y decodificar el token
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    // Validar que el payload contiene los campos requeridos
    if (!payload.sub || !payload.jti) {
      console.warn(`[Auth][${req.id}] Token sin campos requeridos (sub, jti)`);
      throw new AuthenticationError('Token inválido');
    }

    // Verificar si el token está en la blacklist
    const isBlacklisted = await isTokenBlacklisted(payload.jti);
    if (isBlacklisted) {
      console.warn(`[Auth][${req.id}] Token revocado:`, {
        jti: payload.jti,
        userId: payload.sub,
      });
      throw new TokenRevokedError('Token revocado');
    }

    // Cargar roles del usuario desde la base de datos (más seguro que confiar en el token)
    // Esto previene que un usuario modifique sus roles en el token
    let userRoles = [];
    try {
      const rolesResult = await pool.query(
        `SELECT r.nombre 
         FROM usuarios_roles ur
         INNER JOIN roles r ON ur.rol_id = r.id
         WHERE ur.usuario_id = $1 
           AND ur.activo = TRUE 
           AND ur.deleted_at IS NULL
           AND r.activo = TRUE
           AND r.deleted_at IS NULL`,
        [payload.sub]
      );
      userRoles = rolesResult.rows.map((row) => row.nombre);
    } catch (dbError) {
      console.error(`[Auth][${req.id}] Error loading user roles:`, dbError);
      // Si falla la carga de roles, usar los del token como fallback
      userRoles = payload.roles || [];
    }

    // Adjuntar información del usuario al request
    req.user = {
      id: payload.sub,
      email: payload.email,
      roles: userRoles,
      jti: payload.jti,
    };

    // Log de autenticación exitosa (sin datos sensibles)
    console.info(`[Auth][${req.id}] Autenticación exitosa:`, {
      userId: req.user.id,
      roles: req.user.roles,
      path: req.path,
      method: req.method,
    });

    return next();
  } catch (err) {
    // Manejar diferentes tipos de errores de JWT
    if (err instanceof TokenRevokedError) {
      throw err;
    }

    if (err.name === 'TokenExpiredError') {
      console.warn(`[Auth][${req.id}] Token expirado`);
      throw new TokenExpiredError('Token expirado');
    }

    if (err.name === 'JsonWebTokenError') {
      console.warn(`[Auth][${req.id}] Token inválido:`, err.message);
      throw new AuthenticationError('Token inválido');
    }

    if (err.name === 'NotBeforeError') {
      console.warn(`[Auth][${req.id}] Token usado antes de tiempo`);
      throw new AuthenticationError('Token no válido aún');
    }

    // Error desconocido
    console.error(`[Auth][${req.id}] Error de autenticación:`, err);
    throw new AuthenticationError('Error de autenticación');
  }
}

/**
 * Middleware opcional de autenticación JWT
 * Similar a authJwt pero no lanza error si no hay token
 * Útil para endpoints que pueden ser públicos o privados
 */
async function optionalAuthJwt(req, res, next) {
  const authHeader = req.headers.authorization;

  // Si no hay header, continuar sin autenticar
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Si hay header, validar como authJwt normal
  try {
    await authJwt(req, res, next);
  } catch (error) {
    // Si falla la autenticación, continuar sin usuario
    console.warn(`[Auth][${req.id}] Autenticación opcional falló:`, error.message);
    return next();
  }
}

module.exports = { authJwt, optionalAuthJwt, isTokenBlacklisted, hashToken };

