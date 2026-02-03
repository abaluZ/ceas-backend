// Controlador de autenticación
// Implementa login, refresh token y logout seguro

// NOTA: Implementación simplificada a nivel de endpoints.
// La lógica interna (consultas SQL, bcrypt, etc.) se ubicará en auth.service.

const { validationResult } = require('express-validator');

async function login(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Aquí se delega a auth.service (por implementar) para:
    // - Validar credenciales
    // - Generar access token y refresh token
    // - Registrar sesión y auditoría
    return res.status(501).json({ message: 'login no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function refreshToken(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Delegar a auth.service:
    // - Validar refresh token
    // - Rotar refresh token (invalidar el anterior)
    // - Emitir nuevo access token
    return res.status(501).json({ message: 'refreshToken no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Delegar a auth.service:
    // - Revocar refresh token
    // - Cerrar sesión en tabla sesiones
    return res.status(501).json({ message: 'logout no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  refreshToken,
  logout,
};

