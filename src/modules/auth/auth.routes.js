const express = require('express');
const { body } = require('express-validator');
const authController = require('./auth.controller');

const router = express.Router();

// POST /api/auth/login
// Autenticación con email y password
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
// Obtención de nuevo access token a partir de refresh token
router.post(
  '/refresh',
  [body('refreshToken').isString().notEmpty()],
  authController.refreshToken,
);

// POST /api/auth/logout
// Revocación de refresh token
router.post(
  '/logout',
  [body('refreshToken').isString().notEmpty()],
  authController.logout,
);

module.exports = router;

