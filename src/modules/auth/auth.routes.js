const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const authController = require('./auth.controller');
const twoFactorController = require('./twoFactor.controller');
const { authJwt } = require('../../middlewares/authJwt');

const router = express.Router();

// Limitador estricto específico para el endpoint de verificación 2FA
const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de verificación. Intente más tarde.' },
});

// ─── Endpoints de autenticación base ────────────────────────────────────────

// POST /api/auth/login
router.post(
  '/login',
  [
    body('email')
      .isEmail()
      .trim()
      .customSanitizer((value) => value.toLowerCase()),
    body('password').isString().isLength({ min: 8, max: 72 }),
  ],
  authController.login,
);

// POST /api/auth/refresh
router.post(
  '/refresh',
  [body('refreshToken').isString().notEmpty()],
  authController.refreshToken,
);

// POST /api/auth/logout
router.post(
  '/logout',
  [body('refreshToken').isString().notEmpty()],
  authController.logout,
);

// ─── Endpoints de 2FA ────────────────────────────────────────────────────────
// Todos heredan el authLimiter aplicado en app.js al prefijo /api/auth

// GET /api/auth/2fa/status — estado actual del 2FA del usuario
router.get('/2fa/status', authJwt, twoFactorController.getStatus);

// POST /api/auth/2fa/setup — genera secreto y QR (aún no activa 2FA)
router.post('/2fa/setup', authJwt, twoFactorController.setup);

// POST /api/auth/2fa/activar — confirma primer código y activa el 2FA
router.post(
  '/2fa/activar',
  authJwt,
  [body('codigo').isString().isLength({ min: 6, max: 6 }).matches(/^\d{6}$/)],
  twoFactorController.activar,
);

// POST /api/auth/2fa/verificar — valida temp_token + código durante el login
router.post(
  '/2fa/verificar',
  verifyLimiter,
  [
    body('temp_token').isString().notEmpty(),
    body('codigo').isString().isLength({ min: 6, max: 6 }).matches(/^\d{6}$/),
  ],
  twoFactorController.verificar,
);

// POST /api/auth/2fa/deshabilitar — desactiva 2FA previa verificación de contraseña
router.post(
  '/2fa/deshabilitar',
  authJwt,
  [body('password').isString().isLength({ min: 8, max: 72 })],
  twoFactorController.deshabilitar,
);

module.exports = router;
