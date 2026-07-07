// Controlador de autenticación de dos factores (TOTP)

const { validationResult } = require('express-validator');
const twoFactorService = require('../../services/twoFactor.service');

async function setup(req, res, next) {
  try {
    const userId = req.user.id;
    const email = req.user.email;
    const result = await twoFactorService.setup2FA(userId, email);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getStatus(req, res, next) {
  try {
    const result = await twoFactorService.getStatus(req.user.id);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function activar(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { codigo } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const result = await twoFactorService.activate2FA(req.user.id, codigo, ipAddress);
    return res.status(200).json(result);
  } catch (err) {
    if (err.message === 'Código inválido') {
      return res.status(400).json({ error: err.message });
    }
    if (err.message.includes('no configurado')) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
}

async function verificar(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { temp_token, codigo } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('user-agent');
    const dispositivo = req.body.dispositivo || 'mobile';

    const result = await twoFactorService.verify2FA(
      temp_token,
      codigo,
      ipAddress,
      userAgent,
      dispositivo,
    );

    return res.status(200).json({
      message: 'Login exitoso',
      ...result,
    });
  } catch (err) {
    // Mensaje genérico para no revelar estado del usuario
    if (err.message === 'Código inválido o expirado') {
      return res.status(401).json({ error: 'Código inválido o expirado' });
    }
    return next(err);
  }
}

async function deshabilitar(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { password } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const result = await twoFactorService.disable2FA(req.user.id, password, ipAddress);
    return res.status(200).json(result);
  } catch (err) {
    if (err.message === 'Contraseña incorrecta') {
      return res.status(401).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = { setup, getStatus, activar, verificar, deshabilitar };
