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

// PATCH /api/payments/:id - Actualizar pago
router.patch(
  '/:id',
  [param('id').isUUID()],
  paymentsController.updatePayment,
);

// DELETE /api/payments/:id - Soft delete de pago (solo admin financiero)
router.delete(
  '/:id',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [param('id').isUUID()],
  paymentsController.softDeletePayment,
);

// GET /api/payments/my/pending - Pagos pendientes
router.get('/my/pending', paymentsController.getPendingPayments);

// GET /api/payments/my/today - Pagos al día
router.get('/my/today', paymentsController.getTodayPayments);

// GET /api/payments/my/recent - Pagos recientes
router.get('/my/recent', paymentsController.getRecentPayments);

// GET /api/payments/my/history - Historial completo
router.get('/my/history', paymentsController.getPaymentHistory);

// GET /api/payments/acciones/valor - Valor actual de acciones
router.get('/acciones/valor', paymentsController.getAccionesCampoEcuestreValue);

// GET /api/payments/acciones/my - Mis acciones
router.get('/acciones/my', paymentsController.getUserAcciones);

// GET /api/payments/acciones - Todas las acciones (solo admin financiero)
router.get(
  '/acciones',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  paymentsController.getAllAcciones,
);

// GET /api/payments/acciones/:id - Obtener acción por ID
router.get(
  '/acciones/:id',
  [param('id').isUUID()],
  paymentsController.getAccionById,
);

// DELETE /api/payments/acciones/:id - Soft delete de acción (solo admin financiero)
router.delete(
  '/acciones/:id',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [param('id').isUUID()],
  paymentsController.softDeleteAccion,
);

// PUT /api/payments/acciones/valor - Actualizar valor de acciones (solo admin financiero)
router.put(
  '/acciones/valor',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [
    body('valor_accion').isFloat({ gt: 0 }),
  ],
  paymentsController.updateAccionesCampoEcuestreValue,
);

// PUT /api/payments/acciones/usuario - Crear/actualizar acciones de usuario (solo admin)
router.put(
  '/acciones/usuario',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [
    body('usuario_id').isUUID(),
    body('numero_acciones').optional().isInt({ min: 0 }),
    body('valor_accion').optional().isFloat({ min: 0 }),
  ],
  paymentsController.upsertUserAcciones,
);

module.exports = router;

