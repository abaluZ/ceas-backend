const express = require('express');
const { body, param } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const paymentsController = require('./payments.controller');

const router = express.Router();

// Todas las rutas de pagos requieren autenticación
router.use(authJwt);

// GET /api/payments - Admin financiero y super admin
router.get(
  '/',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  paymentsController.listPayments,
);

// GET /api/payments/my - Pagos propios (usuario general)
router.get('/my', paymentsController.listMyPayments);

// POST /api/payments - Crear pago (usuario + admins)
router.post(
  '/',
  [
    body('monto').isFloat({ gt: 0 }),
    body('moneda').isString().isLength({ min: 3, max: 3 }),
    body('metodo_pago').isString().notEmpty(),
  ],
  paymentsController.createPayment,
);

// GET /api/payments/:id
router.get(
  '/:id',
  [param('id').isUUID()],
  paymentsController.getPaymentById,
);

module.exports = router;

