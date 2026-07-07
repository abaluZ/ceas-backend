// Servicio de autenticación
// Implementa lógica de login, refresh token, logout con seguridad

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID: uuidv4 } = require('crypto');
const { pool } = require('../config/db');
const crypto = require('crypto');

const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 30;

/**
 * Autentica un usuario y genera tokens JWT
 */
async function login(email, password, ipAddress, userAgent, dispositivo) {
  let client;
  let transactionStarted = false;
  
  try {
    client = await pool.connect();
  } catch (dbError) {
    // Error de conexión a la base de datos
    console.error('[Auth] Error conectando a PostgreSQL:', dbError.message);
    throw new Error('Error de conexión con el servidor. Por favor, intente más tarde.');
  }
  
  try {
    await client.query('BEGIN');
    transactionStarted = true;

    // Buscar usuario activo
    const userResult = await client.query(
      `SELECT id, email, password_hash, nombre, apellido, activo,
              email_verificado, intentos_fallidos, bloqueado_hasta,
              totp_habilitado
       FROM usuarios
       WHERE email = $1 AND deleted_at IS NULL`,
      [email]
    );

    if (userResult.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Credenciales inválidas');
    }

    const user = userResult.rows[0];

    // Verificar si el usuario está bloqueado
    if (user.bloqueado_hasta && new Date(user.bloqueado_hasta) > new Date()) {
      await client.query('COMMIT');
      throw new Error('Cuenta temporalmente bloqueada. Intente más tarde.');
    }

    // Verificar contraseña
    const passwordValid = await bcrypt.compare(password, user.password_hash);
    
    if (!passwordValid) {
      // Incrementar intentos fallidos
      const newAttempts = (user.intentos_fallidos || 0) + 1;
      const shouldLock = newAttempts >= MAX_LOGIN_ATTEMPTS;
      const lockUntil = shouldLock 
        ? new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000)
        : null;

      await client.query(
        `UPDATE usuarios 
         SET intentos_fallidos = $1, bloqueado_hasta = $2
         WHERE id = $3`,
        [newAttempts, lockUntil, user.id]
      );

      await client.query('COMMIT');
      throw new Error('Credenciales inválidas');
    }

    // Verificar que el usuario esté activo
    if (!user.activo) {
      await client.query('COMMIT');
      throw new Error('Cuenta desactivada');
    }

    // Resetear intentos fallidos
    await client.query(
      `UPDATE usuarios
       SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [user.id]
    );

    // Si el usuario tiene 2FA activo, emitir temp_token en lugar de tokens normales
    if (user.totp_habilitado) {
      const tempToken = jwt.sign(
        { sub: user.id, tipo: 'pre_2fa' },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '5m' }
      );
      await client.query('COMMIT');
      return { requiere_2fa: true, temp_token: tempToken };
    }

    // Obtener roles del usuario
    const rolesResult = await client.query(
      `SELECT r.nombre, r.nivel_prioridad
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND ur.deleted_at IS NULL
         AND r.activo = TRUE AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [user.id]
    );

    const roles = rolesResult.rows.map(row => row.nombre);

    // Generar tokens
    const jti = uuidv4();
    const accessToken = jwt.sign(
      {
        sub: user.id,
        id: user.id,
        email: user.email,
        roles: roles,
        jti: jti,
      },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: ACCESS_TOKEN_EXPIRY }
    );

    const refreshToken = crypto.randomBytes(64).toString('hex');
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 días

    // Guardar refresh token
    await client.query(
      `INSERT INTO refresh_tokens (usuario_id, token_hash, dispositivo, ip_address, user_agent, expira_en)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [user.id, refreshTokenHash, dispositivo, ipAddress, userAgent, expiresAt]
    );

    // Registrar sesión
    await client.query(
      `INSERT INTO sesiones (usuario_id, token_jwt_id, ip_address, user_agent, dispositivo, activa)
       VALUES ($1, $2, $3, $4, $5, TRUE)`,
      [user.id, jti, ipAddress, userAgent, dispositivo]
    );

    // Establecer contexto para auditoría (RLS)
    // SET LOCAL no acepta parámetros, usar interpolación segura
    await client.query(`SET LOCAL app.current_user_id = '${user.id}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${ipAddress.replace(/'/g, "''")}'`);
    await client.query(`SET LOCAL app.current_user_agent = '${(userAgent || '').replace(/'/g, "''")}'`);

    // Registrar login en auditoría
    try {
      await client.query(
        `SELECT registrar_accion_auditoria('login', 'usuarios', $1, 'exito', NULL)`,
        [user.id]
      );
    } catch (auditError) {
      // Si falla la auditoría, loguear pero no fallar el login
      console.error('Error registrando auditoría de login:', auditError);
    }

    await client.query('COMMIT');

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        nombre: user.nombre,
        apellido: user.apellido,
        roles: roles,
      },
    };
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        // Ignorar errores de rollback si no hay transacción
        if (!rollbackError.message.includes('no transaction in progress')) {
          console.error('[Auth] Error en rollback:', rollbackError);
        }
      }
    }
    throw error;
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * Refresca el access token usando un refresh token válido
 */
async function refreshAccessToken(refreshToken, ipAddress, userAgent) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Hash del refresh token para buscar
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    // Buscar refresh token válido
    const tokenResult = await client.query(
      `SELECT rt.id, rt.usuario_id, rt.expira_en, rt.revocado, u.activo, u.deleted_at
       FROM refresh_tokens rt
       INNER JOIN usuarios u ON rt.usuario_id = u.id
       WHERE rt.token_hash = $1 AND rt.revocado = FALSE`,
      [refreshTokenHash]
    );

    if (tokenResult.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Refresh token inválido');
    }

    const token = tokenResult.rows[0];

    // Verificar expiración
    if (new Date(token.expira_en) < new Date()) {
      await client.query(
        `UPDATE refresh_tokens SET revocado = TRUE WHERE id = $1`,
        [token.id]
      );
      await client.query('COMMIT');
      throw new Error('Refresh token expirado');
    }

    // Verificar que el usuario esté activo
    if (!token.activo || token.deleted_at) {
      await client.query('COMMIT');
      throw new Error('Usuario inactivo');
    }

    // Obtener roles actualizados
    const rolesResult = await client.query(
      `SELECT r.nombre, r.nivel_prioridad
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND ur.deleted_at IS NULL
         AND r.activo = TRUE AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [token.usuario_id]
    );

    const roles = rolesResult.rows.map(row => row.nombre);

    // Obtener email del usuario
    const userResult = await client.query(
      `SELECT email FROM usuarios WHERE id = $1`,
      [token.usuario_id]
    );

    // Generar nuevo access token
    const jti = uuidv4();
    const accessToken = jwt.sign(
      {
        sub: token.usuario_id,
        id: token.usuario_id,
        email: userResult.rows[0].email,
        roles: roles,
        jti: jti,
      },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: ACCESS_TOKEN_EXPIRY }
    );

    // Rotar refresh token (invalidar el anterior y crear uno nuevo)
    await client.query(
      `UPDATE refresh_tokens SET revocado = TRUE WHERE id = $1`,
      [token.id]
    );

    const newRefreshToken = crypto.randomBytes(64).toString('hex');
    const newRefreshTokenHash = crypto.createHash('sha256').update(newRefreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await client.query(
      `INSERT INTO refresh_tokens (usuario_id, token_hash, dispositivo, ip_address, user_agent, expira_en)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [token.usuario_id, newRefreshTokenHash, null, ipAddress, userAgent, expiresAt]
    );

    // Actualizar sesión
    await client.query(
      `WITH last_session AS (
         SELECT id
         FROM sesiones
         WHERE usuario_id = $2 AND activa = TRUE
         ORDER BY inicio_sesion DESC
         LIMIT 1
       )
       UPDATE sesiones s
       SET token_jwt_id = $1, fin_sesion = NULL, activa = TRUE
       FROM last_session ls
       WHERE s.id = ls.id`,
      [jti, token.usuario_id]
    );

    await client.query('COMMIT');

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Cierra sesión y revoca tokens
 */
async function logout(userId, refreshToken, ipAddress) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Revocar refresh token si se proporciona
    if (refreshToken) {
      const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await client.query(
        `UPDATE refresh_tokens 
         SET revocado = TRUE 
         WHERE token_hash = $1 AND usuario_id = $2`,
        [refreshTokenHash, userId]
      );
    } else {
      // Revocar todos los refresh tokens del usuario
      await client.query(
        `UPDATE refresh_tokens 
         SET revocado = TRUE 
         WHERE usuario_id = $1 AND revocado = FALSE`,
        [userId]
      );
    }

    // Cerrar sesiones activas
    await client.query(
      `UPDATE sesiones 
       SET fin_sesion = CURRENT_TIMESTAMP, activa = FALSE, cerrada_por = 'usuario'
       WHERE usuario_id = $1 AND activa = TRUE`,
      [userId]
    );

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${(ipAddress || '').replace(/'/g, "''")}'`);

    // Registrar logout en auditoría
    await client.query(
      `SELECT registrar_accion_auditoria('logout', 'sesiones', $1, 'exito', NULL)`,
      [userId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  login,
  refreshAccessToken,
  logout,
};
