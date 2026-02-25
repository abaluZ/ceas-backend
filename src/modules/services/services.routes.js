const express = require('express');
const { body, param } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const servicesController = require('./services.controller');

const router = express.Router();

// Rutas de servicios: lectura pública básica y gestión por administradores

// GET /api/services - lista de servicios (pública/autenticada)
router.get('/', servicesController.listServices);

// GET /api/services/:id - obtener servicio por ID
router.get(
  '/:id',
  [param('id').isUUID()],
  servicesController.getServiceById,
);

// A partir de aquí, se requiere autenticación para modificar
router.use(authJwt);

// POST /api/services - crear servicio (administradores de área)
router.post(
  '/',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [
    body('nombre').isString().notEmpty(),
    body('categoria').isString().notEmpty(),
    body('precio').isFloat({ min: 0 }),
  ],
  servicesController.createService,
);

// PATCH /api/services/:id - actualizar servicio
router.patch(
  '/:id',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [param('id').isUUID()],
  servicesController.updateService,
);

// DELETE /api/services/:id - desactivar (soft delete)
router.delete(
  '/:id',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  [param('id').isUUID()],
  servicesController.softDeleteService,
);

module.exports = router;

