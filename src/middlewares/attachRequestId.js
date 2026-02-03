// Middleware para asignar un ID de request (para trazabilidad y auditoría)
const { v4: uuidv4 } = require('uuid');

function attachRequestId(req, _res, next) {
  req.id = req.id || uuidv4();
  next();
}

module.exports = { attachRequestId };

