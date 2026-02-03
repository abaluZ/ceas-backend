// Controlador de pagos
// Considera datos financieros sensibles y registro obligatorio en auditoría

const { validationResult } = require('express-validator');

async function listPayments(_req, res, next) {
  try {
    // Implementar: listado paginado de pagos para administradores financieros
    return res.status(501).json({ message: 'listPayments no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function listMyPayments(req, res, next) {
  try {
    // Implementar: listado de pagos del usuario autenticado, sin exponer datos de otros
    return res.status(501).json({ message: 'listMyPayments no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function createPayment(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: creación de pago, protección de datos sensibles, auditoría
    return res.status(501).json({ message: 'createPayment no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function getPaymentById(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: obtener pago por ID, controlando acceso (propio vs admin)
    return res.status(501).json({ message: 'getPaymentById no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listPayments,
  listMyPayments,
  createPayment,
  getPaymentById,
};

