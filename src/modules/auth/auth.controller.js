// Controlador de autenticación
// Implementa login, refresh token y logout seguro

const { validationResult } = require('express-validator');
const authService = require('../../services/auth.service');

async function login(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { email, password, rol } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('user-agent');
    const dispositivo = req.body.dispositivo || 'web';

    const result = await authService.login(email, password, ipAddress, userAgent, dispositivo);

    return res.status(200).json({
      message: 'Login exitoso',
      ...result,
    });
  } catch (err) {
    if (err.message === 'Credenciales inválidas' || err.message.includes('bloqueada')) {
      return res.status(401).json({ error: err.message });
    }
    return next(err);
  }
}

async function refreshToken(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { refreshToken } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('user-agent');

    const result = await authService.refreshAccessToken(refreshToken, ipAddress, userAgent);

    return res.status(200).json({
      message: 'Token refrescado exitosamente',
      ...result,
    });
  } catch (err) {
    if (err.message.includes('inválido') || err.message.includes('expirado')) {
      return res.status(401).json({ error: err.message });
    }
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const userId = req.user?.id;
    const { refreshToken } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;

    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    await authService.logout(userId, refreshToken, ipAddress);

    return res.status(200).json({ message: 'Logout exitoso' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  refreshToken,
  logout,
};

