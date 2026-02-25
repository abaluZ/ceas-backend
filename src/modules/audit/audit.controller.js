// Controlador de auditoría
// Consulta segura de logs y sesiones, respetando RLS y mínimo privilegio

const { validationResult } = require('express-validator');
const auditService = require('../../services/audit.service');

async function listLogs(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const filters = {
      entidad: req.query.entidad,
      usuario_id: req.query.usuario_id,
      accion: req.query.accion,
      resultado: req.query.resultado,
      fecha_desde: req.query.fecha_desde,
      fecha_hasta: req.query.fecha_hasta,
    };

    const result = await auditService.listAuditLogs(page, limit, filters);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function listSessions(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const filters = {
      usuario_id: req.query.usuario_id,
      activa: req.query.activa !== undefined ? req.query.activa === 'true' : undefined,
    };

    const result = await auditService.listSessions(page, limit, filters);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLogs,
  listSessions,
};
