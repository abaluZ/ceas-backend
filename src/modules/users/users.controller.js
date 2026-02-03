// Controlador de usuarios
// Endpoints alineados con Secure by Design: mínimo privilegio, soft delete, sin fuga de datos sensibles

const { validationResult } = require('express-validator');

async function getMe(req, res, next) {
  try {
    // Implementar: obtener datos del usuario actual (sin campos sensibles)
    return res.status(501).json({ message: 'getMe no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(_req, res, next) {
  try {
    // Implementar: lista paginada de usuarios para administración
    return res.status(501).json({ message: 'listUsers no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function getUserById(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: obtener usuario por ID con control de acceso (propio o admin)
    return res.status(501).json({ message: 'getUserById no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: creación segura de usuario con hash de contraseña y rol
    return res.status(501).json({ message: 'createUser no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: actualización controlada (no permitir cambiar rol/estado desde usuario general)
    return res.status(501).json({ message: 'updateUser no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function softDeleteUser(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: soft delete (deleted_at) + registro en auditoría
    return res.status(501).json({ message: 'softDeleteUser no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMe,
  listUsers,
  getUserById,
  createUser,
  updateUser,
  softDeleteUser,
};

