// Controlador de servicios (deportivos, hotel, comedores, salones)

const { validationResult } = require('express-validator');

async function listServices(_req, res, next) {
  try {
    // Implementar: listado de servicios visibles (filtrar por activo/deleted_at)
    return res.status(501).json({ message: 'listServices no implementado aún (plantilla de rutas lista)' });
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
    // Implementar: creación de servicio con registro de administrador responsable
    return res.status(501).json({ message: 'createService no implementado aún (plantilla de rutas lista)' });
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
    // Implementar: actualización controlada según rol del administrador
    return res.status(501).json({ message: 'updateService no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function softDeleteService(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: soft delete de servicio + auditoría
    return res.status(501).json({ message: 'softDeleteService no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listServices,
  createService,
  updateService,
  softDeleteService,
};

