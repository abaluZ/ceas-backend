const express = require('express');
const { body, param } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const reservationsController = require('./reservations.controller');

const router = express.Router();

// Todas las reservas requieren usuario autenticado
router.use(authJwt);

// GET /api/reservations/my - Reservas propias
router.get('/my', reservationsController.listMyReservations);

// GET /api/reservations - Reservas globales (administradores)
router.get(
  '/',
  requireRole([
    'SUPER_ADMINISTRADOR',
    'ADMINISTRADOR_DEPORTIVO',
    'ADMINISTRADOR_HOTEL_SALONES',
    'ADMINISTRADOR_COMEDORES',
  ]),
  reservationsController.listReservations,
);

// POST /api/reservations - Crear reserva
router.post(
  '/',
  [
    body('servicio_id').isUUID(),
    body('fecha_reserva').isISO8601(),
    body('numero_personas').optional().isInt({ gt: 0 }),
  ],
  reservationsController.createReservation,
);

// PATCH /api/reservations/:id/cancel - Cancelar reserva propia o por admin
router.patch(
  '/:id/cancel',
  [param('id').isUUID()],
  reservationsController.cancelReservation,
);

module.exports = router;

