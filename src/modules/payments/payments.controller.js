// Controlador de pagos
// Considera datos financieros sensibles y registro obligatorio en auditoría

const { validationResult } = require('express-validator');
const paymentService = require('../../services/payment.service');

async function listPayments(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const filters = {
      estado: req.query.estado,
      usuario_id: req.query.usuario_id,
    };

    const result = await paymentService.listPayments(page, limit, filters);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function listMyPayments(req, res, next) {
  try {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await paymentService.listMyPayments(userId, page, limit);

    return res.status(200).json(result);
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
    const userId = req.user.id;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const paymentData = {
      monto: req.body.monto,
      moneda: req.body.moneda || 'BOB',
      metodo_pago: req.body.metodo_pago,
      numero_transaccion: req.body.numero_transaccion,
      referencia_pago: req.body.referencia_pago,
      estado: req.body.estado || 'pendiente',
      ipAddress,
    };

    const payment = await paymentService.createPayment(paymentData, userId);

    return res.status(201).json({
      message: 'Pago creado exitosamente',
      payment,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPaymentById(req, res, next) {
  try {
    const { id } = req.params;
    const requesterId = req.user.id;

    const payment = await paymentService.getPaymentById(id, requesterId);

    if (!payment) {
      return res.status(404).json({ error: 'Pago no encontrado' });
    }

    return res.status(200).json(payment);
  } catch (err) {
    return next(err);
  }
}

async function getPendingPayments(req, res, next) {
  try {
    const userId = req.user.id;
    const payments = await paymentService.getPendingPayments(userId);
    return res.status(200).json({ payments });
  } catch (err) {
    return next(err);
  }
}

async function getTodayPayments(req, res, next) {
  try {
    const userId = req.user.id;
    const payments = await paymentService.getTodayPayments(userId);
    return res.status(200).json({ payments });
  } catch (err) {
    return next(err);
  }
}

async function getRecentPayments(req, res, next) {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit) || 10;
    const payments = await paymentService.getRecentPayments(userId, limit);
    return res.status(200).json({ payments });
  } catch (err) {
    return next(err);
  }
}

async function getAccionesCampoEcuestreValue(_req, res, next) {
  try {
    const value = await paymentService.getAccionesCampoEcuestreValue();
    return res.status(200).json(value);
  } catch (err) {
    return next(err);
  }
}

async function getUserAcciones(req, res, next) {
  try {
    const userId = req.user.id;
    const acciones = await paymentService.getUserAcciones(userId);
    // Si no hay acciones, retornar null en lugar de error
    return res.status(200).json({ acciones: acciones || null });
  } catch (err) {
    return next(err);
  }
}

async function getPaymentHistory(req, res, next) {
  try {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const result = await paymentService.getPaymentHistory(userId, page, limit);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function updateAccionesCampoEcuestreValue(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const updatedBy = req.user.id;
    const nuevoValor = parseFloat(req.body.valor_accion);

    if (isNaN(nuevoValor) || nuevoValor < 0) {
      return res.status(400).json({ error: 'El valor de la acción debe ser un número positivo' });
    }

    const result = await paymentService.updateAccionesCampoEcuestreValue(nuevoValor, updatedBy);

    return res.status(200).json({
      message: 'Valor de acciones actualizado exitosamente',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePayment(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const requesterId = req.user.id;
    const updateData = {
      monto: req.body.monto,
      moneda: req.body.moneda,
      metodo_pago: req.body.metodo_pago,
      estado: req.body.estado,
      fecha_pago: req.body.fecha_pago ? new Date(req.body.fecha_pago) : undefined,
      notas: req.body.notas,
    };

    const payment = await paymentService.updatePayment(id, updateData, requesterId);

    return res.status(200).json({
      message: 'Pago actualizado exitosamente',
      payment,
    });
  } catch (err) {
    if (err.message === 'Pago no encontrado' || err.message.includes('permiso')) {
      return res.status(err.message.includes('permiso') ? 403 : 404).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeletePayment(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const payment = await paymentService.softDeletePayment(id, deletedBy);

    return res.status(200).json({
      message: 'Pago eliminado exitosamente',
      payment,
    });
  } catch (err) {
    if (err.message === 'Pago no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function getAccionById(req, res, next) {
  try {
    const { id } = req.params;
    const requesterId = req.user.id;

    const accion = await paymentService.getAccionById(id, requesterId);

    if (!accion) {
      return res.status(404).json({ error: 'Acción no encontrada' });
    }

    return res.status(200).json(accion);
  } catch (err) {
    if (err.message.includes('permiso')) {
      return res.status(403).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeleteAccion(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const accion = await paymentService.softDeleteAccion(id, deletedBy);

    return res.status(200).json({
      message: 'Acción eliminada exitosamente',
      accion,
    });
  } catch (err) {
    if (err.message === 'Acción no encontrada') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function getAllAcciones(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 100;

    const result = await paymentService.getAllAcciones(page, limit);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function upsertUserAcciones(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const updatedBy = req.user.id;
    const { usuario_id, numero_acciones, valor_accion, fecha_adquisicion, notas } = req.body;

    if (!usuario_id) {
      return res.status(400).json({ error: 'usuario_id es requerido' });
    }

    const result = await paymentService.upsertUserAcciones(
      usuario_id,
      parseInt(numero_acciones) || 0,
      parseFloat(valor_accion) || 0,
      fecha_adquisicion ? new Date(fecha_adquisicion) : null,
      notas || null,
      updatedBy
    );

    return res.status(200).json({
      message: 'Acciones del usuario actualizadas exitosamente',
      acciones: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listPayments,
  listMyPayments,
  createPayment,
  getPaymentById,
  updatePayment,
  softDeletePayment,
  getPendingPayments,
  getTodayPayments,
  getRecentPayments,
  getAccionesCampoEcuestreValue,
  getUserAcciones,
  getAccionById,
  softDeleteAccion,
  getAllAcciones,
  getPaymentHistory,
  updateAccionesCampoEcuestreValue,
  upsertUserAcciones,
};
