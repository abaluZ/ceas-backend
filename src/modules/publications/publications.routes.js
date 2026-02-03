const express = require('express');
const { body, param } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const publicationsController = require('./publications.controller');

const router = express.Router();

// GET /api/publications - listado público (según visibilidad)
router.get('/', publicationsController.listPublications);

// GET /api/publications/:id
router.get(
  '/:id',
  [param('id').isUUID()],
  publicationsController.getPublicationById,
);

// A partir de aquí se requiere autenticación para gestionar contenido
router.use(authJwt);

// POST /api/publications - crear publicación (administradores)
router.post(
  '/',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [
    body('titulo').isString().notEmpty(),
    body('contenido').isString().notEmpty(),
    body('tipo').isString().notEmpty(),
  ],
  publicationsController.createPublication,
);

// PATCH /api/publications/:id
router.patch(
  '/:id',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [param('id').isUUID()],
  publicationsController.updatePublication,
);

// DELETE /api/publications/:id (soft delete)
router.delete(
  '/:id',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [param('id').isUUID()],
  publicationsController.softDeletePublication,
);

module.exports = router;

