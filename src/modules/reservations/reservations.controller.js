// Controlador de reservas

const { validationResult } = require('express-validator');

async function listMyReservations(req, res, next) {
  try {
    // Implementar: listado de reservas propias (respeta RLS en BD)
    return res.status(501).json({ message: 'listMyReservations no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function listReservations(_req, res, next) {
  try {
    // Implementar: reservas globales según rol administrador
    return res.status(501).json({ message: 'listReservations no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function createReservation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: creación de reserva, verificación de capacidad, relación con pago (opcional)
    return res.status(501).json({ message: 'createReservation no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function cancelReservation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: cambio de estado a cancelada (pendiente/comprobaciones de rol)
    return res.status(501).json({ message: 'cancelReservation no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMyReservations,
  listReservations,
  createReservation,
  cancelReservation,
};

