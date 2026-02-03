// Controlador de auditoría
// Consulta segura de logs y sesiones, respetando RLS y mínimo privilegio

const { validationResult } = require('express-validator');

async function listLogs(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    // Implementar: consulta paginada a logs_auditoria con filtros
    return res.status(501).json({ message: 'listLogs no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

async function listSessions(_req, res, next) {
  try {
    // Implementar: listado de sesiones activas desde tabla sesiones
    return res.status(501).json({ message: 'listSessions no implementado aún (plantilla de rutas lista)' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLogs,
  listSessions,
};

