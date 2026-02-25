// Controlador de servicios (deportivos, hotel, comedores, salones)

const { validationResult } = require('express-validator');
const serviceService = require('../../services/service.service');

async function listServices(req, res, next) {
  try {
    const categoria = req.query.categoria || null;
    const services = await serviceService.listServices(categoria);

    return res.status(200).json({ services });
  } catch (err) {
    return next(err);
  }
}

async function getServiceById(req, res, next) {
  try {
    const { id } = req.params;
    const service = await serviceService.getServiceById(id);

    if (!service) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    return res.status(200).json(service);
  } catch (err) {
    return next(err);
  }
}

async function createService(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const createdBy = req.user.id;
    const serviceData = {
      nombre: req.body.nombre,
      descripcion: req.body.descripcion,
      categoria: req.body.categoria,
      precio: req.body.precio,
      moneda: req.body.moneda || 'BOB',
      duracion_minutos: req.body.duracion_minutos,
      capacidad_maxima: req.body.capacidad_maxima,
      activo: req.body.activo,
    };

    const service = await serviceService.createService(serviceData, createdBy);

    return res.status(201).json({
      message: 'Servicio creado exitosamente',
      service,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateService(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const requesterId = req.user.id;
    const updateData = {
      nombre: req.body.nombre,
      descripcion: req.body.descripcion,
      precio: req.body.precio,
      duracion_minutos: req.body.duracion_minutos,
      capacidad_maxima: req.body.capacidad_maxima,
      activo: req.body.activo,
    };

    const service = await serviceService.updateService(id, updateData, requesterId);

    return res.status(200).json({
      message: 'Servicio actualizado exitosamente',
      service,
    });
  } catch (err) {
    if (err.message === 'Servicio no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeleteService(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const service = await serviceService.softDeleteService(id, deletedBy);

    return res.status(200).json({
      message: 'Servicio eliminado exitosamente',
      service,
    });
  } catch (err) {
    if (err.message === 'Servicio no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = {
  listServices,
  getServiceById,
  createService,
  updateService,
  softDeleteService,
};
