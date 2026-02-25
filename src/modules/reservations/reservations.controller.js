// Controlador de reservas

const { validationResult } = require('express-validator');
const reservationService = require('../../services/reservation.service');

async function listMyReservations(req, res, next) {
  try {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await reservationService.listMyReservations(userId, page, limit);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function listReservations(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const filters = {
      estado: req.query.estado,
      servicio_id: req.query.servicio_id,
    };

    const result = await reservationService.listReservations(page, limit, filters);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getReservationById(req, res, next) {
  try {
    const { id } = req.params;
    const requesterId = req.user.id;

    const reservation = await reservationService.getReservationById(id, requesterId);

    if (!reservation) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }

    return res.status(200).json(reservation);
  } catch (err) {
    if (err.message.includes('permiso')) {
      return res.status(403).json({ error: err.message });
    }
    return next(err);
  }
}

async function updateReservation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const requesterId = req.user.id;
    const updateData = {
      fecha_reserva: req.body.fecha_reserva ? new Date(req.body.fecha_reserva) : undefined,
      fecha_fin: req.body.fecha_fin ? new Date(req.body.fecha_fin) : undefined,
      estado: req.body.estado,
      numero_personas: req.body.numero_personas,
      notas: req.body.notas,
    };

    const reservation = await reservationService.updateReservation(id, updateData, requesterId);

    return res.status(200).json({
      message: 'Reserva actualizada exitosamente',
      reservation,
    });
  } catch (err) {
    if (err.message === 'Reserva no encontrada' || err.message.includes('permiso')) {
      return res.status(err.message.includes('permiso') ? 403 : 404).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeleteReservation(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const reservation = await reservationService.softDeleteReservation(id, deletedBy);

    return res.status(200).json({
      message: 'Reserva eliminada exitosamente',
      reservation,
    });
  } catch (err) {
    if (err.message === 'Reserva no encontrada' || err.message.includes('permiso')) {
      return res.status(err.message.includes('permiso') ? 403 : 404).json({ error: err.message });
    }
    return next(err);
  }
}

async function createReservation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const userId = req.user.id;
    const reservationData = {
      servicio_id: req.body.servicio_id,
      fecha_reserva: req.body.fecha_reserva,
      fecha_fin: req.body.fecha_fin,
      numero_personas: req.body.numero_personas || 1,
      notas: req.body.notas,
      estado: req.body.estado || 'pendiente',
    };

    const reservation = await reservationService.createReservation(reservationData, userId);

    return res.status(201).json({
      message: 'Reserva creada exitosamente',
      reservation,
    });
  } catch (err) {
    if (err.message.includes('no encontrado') || err.message.includes('capacidad')) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
}

async function cancelReservation(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const userRoles = req.user.roles || [];
    const isAdmin = userRoles.some(role => 
      role === 'SUPER_ADMINISTRADOR' || 
      role.includes('ADMINISTRADOR')
    );

    const reservation = await reservationService.cancelReservation(id, userId, isAdmin);

    return res.status(200).json({
      message: 'Reserva cancelada exitosamente',
      reservation,
    });
  } catch (err) {
    if (err.message.includes('no encontrada') || err.message.includes('permiso') || err.message.includes('cancelada') || err.message.includes('completada')) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = {
  listMyReservations,
  listReservations,
  getReservationById,
  createReservation,
  updateReservation,
  cancelReservation,
  softDeleteReservation,
};
