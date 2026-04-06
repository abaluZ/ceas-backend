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

// PATCH /api/users/me/password - Cambiar contraseña propia
router.patch(
  '/me/password',
  [
    body('currentPassword').isString().notEmpty(),
    body('newPassword')
      .isString()
      .isLength({ min: 8, max: 72 })
      .matches(/[A-Z]/).withMessage('Debe contener al menos una mayúscula')
      .matches(/[a-z]/).withMessage('Debe contener al menos una minúscula')
      .matches(/[0-9]/).withMessage('Debe contener al menos un número')
      .matches(/[^A-Za-z0-9]/).withMessage('Debe contener al menos un carácter especial'),
  ],
  usersController.changePassword,
);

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
    body('email')
      .isEmail()
      .trim()
      .customSanitizer((value) => value.toLowerCase()),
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

// PATCH /api/users/:id/disable - Deshabilitar usuario (no eliminar)
router.patch(
  '/:id/disable',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [param('id').isUUID()],
  usersController.disableUser,
);

// PATCH /api/users/:id/enable - Habilitar usuario
router.patch(
  '/:id/enable',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [param('id').isUUID()],
  usersController.enableUser,
);

// PATCH /api/users/:id/role - Actualizar rol de un usuario (solo Super Admin)
router.patch(
  '/:id/role',
  requireRole(['SUPER_ADMINISTRADOR']),
  [
    param('id').isUUID(),
    body('rolId').isUUID(),
  ],
  usersController.updateUserRole,
);

// GET /api/users/:id/roles - Obtener roles de un usuario
router.get(
  '/:id/roles',
  requireRole(['SUPER_ADMINISTRADOR']),
  [param('id').isUUID()],
  usersController.getUserRoles,
);

// GET /api/users/:id/permissions - Obtener permisos de un usuario
router.get(
  '/:id/permissions',
  requireRole(['SUPER_ADMINISTRADOR']),
  [param('id').isUUID()],
  usersController.getUserPermissions,
);

// GET /api/users/roles/all - Obtener todos los roles
router.get(
  '/roles/all',
  requireRole(['SUPER_ADMINISTRADOR']),
  usersController.getAllRoles,
);

// GET /api/users/permissions/all - Obtener todos los permisos
router.get(
  '/permissions/all',
  requireRole(['SUPER_ADMINISTRADOR']),
  usersController.getAllPermissions,
);

module.exports = router;

