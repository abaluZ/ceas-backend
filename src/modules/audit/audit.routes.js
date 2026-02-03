const express = require('express');
const { query } = require('express-validator');
const { authJwt } = require('../../middlewares/authJwt');
const { requireRole } = require('../../middlewares/rbac');
const auditController = require('./audit.controller');

const router = express.Router();

// Todas las rutas de auditoría requieren autenticación
router.use(authJwt);

// GET /api/audit/logs - Solo administradores (según RLS, verán más o menos)
router.get(
  '/logs',
  requireRole(['SUPER_ADMINISTRADOR', 'ADMINISTRADOR_FINANCIERO']),
  [
    query('entidad').optional().isString(),
    query('usuario_id').optional().isUUID(),
  ],
  auditController.listLogs,
);

// GET /api/audit/sessions - Sesiones activas (solo admins)
router.get(
  '/sessions',
  requireRole(['SUPER_ADMINISTRADOR']),
  auditController.listSessions,
);

module.exports = router;

