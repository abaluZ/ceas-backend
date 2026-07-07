// Servicio de autenticación de dos factores (TOTP / RFC 6238)

const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { randomUUID: uuidv4 } = require('crypto');
const { pool } = require('../config/db');

const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';

/**
 * Genera un nuevo secreto TOTP y lo guarda en la BD (sin activar aún).
 * Devuelve el secreto base32 y una URL de datos con el código QR.
 */
async function setup2FA(userId, email) {
  const secret = speakeasy.generateSecret({
    name: `CEAS:${email}`,
    issuer: 'CEAS',
  });

  const client = await pool.connect();
  try {
    await client.query(
      `UPDATE usuarios SET totp_secret = $1 WHERE id = $2 AND deleted_at IS NULL`,
      [secret.base32, userId],
    );

    const qr = await QRCode.toDataURL(secret.otpauth_url);
    return { secret: secret.base32, qr };
  } finally {
    client.release();
  }
}

/**
 * Retorna el estado actual de 2FA del usuario.
 */
async function getStatus(userId) {
  const result = await pool.query(
    `SELECT totp_habilitado FROM usuarios WHERE id = $1 AND deleted_at IS NULL`,
    [userId],
  );
  if (!result.rows[0]) throw new Error('Usuario no encontrado');
  return { habilitado: result.rows[0].totp_habilitado === true };
}

/**
 * Verifica el primer código TOTP y activa el 2FA para el usuario.
 */
async function activate2FA(userId, codigo, ipAddress) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `SELECT totp_secret FROM usuarios WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );

    if (!result.rows[0]?.totp_secret) {
      await client.query('ROLLBACK');
      throw new Error('2FA no configurado. Ejecuta setup primero.');
    }

    const valid = speakeasy.totp.verify({
      secret: result.rows[0].totp_secret,
      encoding: 'base32',
      token: codigo,
      window: 1,
    });

    if (!valid) {
      await client.query('ROLLBACK');
      throw new Error('Código inválido');
    }

    await client.query(
      `UPDATE usuarios SET totp_habilitado = TRUE, totp_activado_en = NOW() WHERE id = $1`,
      [userId],
    );

    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${(ipAddress || '').replace(/'/g, "''")}'`);
    try {
      await client.query(
        `SELECT registrar_accion_auditoria('2FA_ACTIVADO', 'usuarios', $1, 'exito', NULL)`,
        [userId],
      );
    } catch (auditErr) {
      console.error('[2FA] Error auditoría 2FA_ACTIVADO:', auditErr.message);
    }

    await client.query('COMMIT');
    return { mensaje: '2FA activado correctamente' };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Verifica temp_token + código TOTP y emite tokens normales si todo es válido.
 * No lanza detalles sobre si el usuario existe o tiene 2FA activo.
 */
async function verify2FA(tempToken, codigo, ipAddress, userAgent, dispositivo) {
  let payload;
  try {
    payload = jwt.verify(tempToken, process.env.JWT_ACCESS_SECRET);
  } catch {
    throw new Error('Código inválido o expirado');
  }

  if (payload.tipo !== 'pre_2fa' || !payload.sub) {
    throw new Error('Código inválido o expirado');
  }

  const userId = payload.sub;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      `SELECT id, email, nombre, apellido, totp_secret, totp_habilitado, activo
       FROM usuarios
       WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );

    const user = userResult.rows[0];

    // Siempre establecer contexto antes de auditar
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${(ipAddress || '').replace(/'/g, "''")}'`);
    await client.query(`SET LOCAL app.current_user_agent = '${(userAgent || '').replace(/'/g, "''")}'`);

    const valid = user?.activo && user?.totp_habilitado &&
      speakeasy.totp.verify({
        secret: user.totp_secret,
        encoding: 'base32',
        token: codigo,
        window: 1,
      });

    if (!valid) {
      try {
        await client.query(
          `SELECT registrar_accion_auditoria('2FA_VERIFICADO_FALLO', 'usuarios', $1, 'fallo', NULL)`,
          [userId],
        );
      } catch (auditErr) {
        console.error('[2FA] Error auditoría 2FA_VERIFICADO_FALLO:', auditErr.message);
      }
      await client.query('COMMIT');
      throw new Error('Código inválido o expirado');
    }

    // Obtener roles actualizados desde BD
    const rolesResult = await client.query(
      `SELECT r.nombre
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND ur.deleted_at IS NULL
         AND r.activo = TRUE AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [userId],
    );
    const roles = rolesResult.rows.map((r) => r.nombre);

    // Generar tokens normales (mismo flujo que login)
    const jti = uuidv4();
    const accessToken = jwt.sign(
      { sub: userId, id: userId, email: user.email, roles, jti },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: ACCESS_TOKEN_EXPIRY },
    );

    const refreshToken = crypto.randomBytes(64).toString('hex');
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await client.query(
      `INSERT INTO refresh_tokens (usuario_id, token_hash, dispositivo, ip_address, user_agent, expira_en)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, refreshTokenHash, dispositivo || 'mobile', ipAddress, userAgent, expiresAt],
    );

    await client.query(
      `INSERT INTO sesiones (usuario_id, token_jwt_id, ip_address, user_agent, dispositivo, activa)
       VALUES ($1, $2, $3, $4, $5, TRUE)`,
      [userId, jti, ipAddress, userAgent, dispositivo || 'mobile'],
    );

    try {
      await client.query(
        `SELECT registrar_accion_auditoria('2FA_VERIFICADO_OK', 'usuarios', $1, 'exito', NULL)`,
        [userId],
      );
    } catch (auditErr) {
      console.error('[2FA] Error auditoría 2FA_VERIFICADO_OK:', auditErr.message);
    }

    await client.query('COMMIT');

    return {
      accessToken,
      refreshToken,
      user: {
        id: userId,
        email: user.email,
        nombre: user.nombre,
        apellido: user.apellido,
        roles,
      },
    };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Desactiva el 2FA después de verificar la contraseña actual.
 */
async function disable2FA(userId, password, ipAddress) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `SELECT password_hash FROM usuarios WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );

    if (!result.rows[0]) {
      await client.query('ROLLBACK');
      throw new Error('Usuario no encontrado');
    }

    const passwordValid = await bcrypt.compare(password, result.rows[0].password_hash);
    if (!passwordValid) {
      await client.query('ROLLBACK');
      throw new Error('Contraseña incorrecta');
    }

    await client.query(
      `UPDATE usuarios
       SET totp_habilitado = FALSE, totp_secret = NULL, totp_activado_en = NULL
       WHERE id = $1`,
      [userId],
    );

    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${(ipAddress || '').replace(/'/g, "''")}'`);
    try {
      await client.query(
        `SELECT registrar_accion_auditoria('2FA_DESHABILITADO', 'usuarios', $1, 'exito', NULL)`,
        [userId],
      );
    } catch (auditErr) {
      console.error('[2FA] Error auditoría 2FA_DESHABILITADO:', auditErr.message);
    }

    await client.query('COMMIT');
    return { mensaje: '2FA deshabilitado correctamente' };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { setup2FA, getStatus, activate2FA, verify2FA, disable2FA };
