// Middleware para asignar un ID de request (para trazabilidad y auditoría)
const { randomUUID } = require('crypto');

function attachRequestId(req, _res, next) {
  req.id = req.id || randomUUID();
  next();
}

module.exports = { attachRequestId };

