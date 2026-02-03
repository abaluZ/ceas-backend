const express = require('express');
const { body, param } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const usersController = require('./users.controller');

const router = express.Router();

// Rutas de usuarios protegidas por JWT
router.use(authJwt);

// GET /api/users/me - Perfil propio
router.get('/me', usersController.getMe);

// GET /api/users - Solo administradores (gestión)
router.get(
  '/',
  requireRole(['SUPER_ADMINISTRADOR']),
  usersController.listUsers,
);

// GET /api/users/:id - Ver usuario específico (admin o el mismo usuario)
router.get(
  '/:id',
  [param('id').isUUID()],
  usersController.getUserById,
);

// POST /api/users - Crear usuario (solo Super Admin)
router.post(
  '/',
  requireRole(['SUPER_ADMINISTRADOR']),
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isString().isLength({ min: 8, max: 72 }),
    body('nombre').isString().notEmpty(),
    body('apellido').isString().notEmpty(),
  ],
  usersController.createUser,
);

// PATCH /api/users/:id - Actualizar usuario (propio o admin)
router.patch(
  '/:id',
  [param('id').isUUID()],
  usersController.updateUser,
);

// DELETE /api/users/:id - Soft delete (solo Super Admin)
router.delete(
  '/:id',
  requireRole(['SUPER_ADMINISTRADOR']),
  [param('id').isUUID()],
  usersController.softDeleteUser,
);

module.exports = router;

