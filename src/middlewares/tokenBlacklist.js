// =====================================================
// SERVICIO DE BLACKLIST DE TOKENS JWT
// Diseño Secure by Design - ISO/IEC 27034
// Usa Redis si está disponible, PostgreSQL como fallback
// =====================================================

const crypto = require('crypto');
const { getRedisClient, isRedisConnected } = require('../config/redis');
const { pool } = require('../config/db');

/**
 * Prefijo para keys de Redis
 */
const BLACKLIST_PREFIX = 'jwt:blacklist:';

/**
 * Genera hash SHA-256 de un token
 * @param {string} token - Token JWT
 * @returns {string} - Hash hexadecimal
 */
function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Agrega un token a la blacklist
 * @param {string} jti - JWT ID
 * @param {string} token - Token completo
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<boolean>}
 */
async function addToBlacklist(jti, token, options = {}) {
    const {
        userId,
        expiresAt,
        reason = 'logout',
        revokedBy = null,
    } = options;

    const tokenHash = hashToken(token);
    const ttl = expiresAt ? Math.floor((new Date(expiresAt) - new Date()) / 1000) : 86400; // 24h default

    try {
        // Intentar usar Redis primero
        if (isRedisConnected()) {
            const redis = getRedisClient();
            const key = `${BLACKLIST_PREFIX}${jti}`;

            await redis.setEx(key, ttl, JSON.stringify({
                jti,
                tokenHash,
                userId,
                reason,
                revokedBy,
                revokedAt: new Date().toISOString(),
            }));

            return true;
        }

        // Fallback a PostgreSQL - query directa (sin función PL/pgSQL)
        const expiraEn = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 86400000);
        await pool.query(
            `INSERT INTO jwt_blacklist (jti, usuario_id, token_hash, expira_en, razon, revocado_por)
             VALUES ($1::UUID, $2::UUID, $3, $4, $5, $6)
             ON CONFLICT (jti) DO NOTHING`,
            [jti, userId, tokenHash, expiraEn, reason, revokedBy]
        );

        return true;
    } catch (error) {
        console.error('[Blacklist] Error agregando token:', error.message);
        return false;
    }
}

/**
 * Verifica si un token está en la blacklist
 * @param {string} jti - JWT ID
 * @returns {Promise<boolean>}
 */
async function isTokenBlacklisted(jti) {
    try {
        // Intentar usar Redis primero
        if (isRedisConnected()) {
            const redis = getRedisClient();
            const key = `${BLACKLIST_PREFIX}${jti}`;
            const exists = await redis.exists(key);
            return exists === 1;
        }

        // Fallback a PostgreSQL - query directa (sin función PL/pgSQL)
        const result = await pool.query(
            `SELECT EXISTS(
                SELECT 1 FROM jwt_blacklist
                WHERE jti = $1::UUID
                  AND expira_en > CURRENT_TIMESTAMP
            ) AS revocado`,
            [jti]
        );

        return result.rows[0]?.revocado || false;
    } catch (error) {
        console.error('[Blacklist] Error verificando token:', error.message);
        // En desarrollo, no bloquear si la tabla no funciona
        // En producción, cambiar a true para fail-safe
        return false;
    }
}

/**
 * Remueve un token de la blacklist (solo para testing/admin)
 * @param {string} jti - JWT ID
 * @returns {Promise<boolean>}
 */
async function removeFromBlacklist(jti) {
    try {
        if (isRedisConnected()) {
            const redis = getRedisClient();
            const key = `${BLACKLIST_PREFIX}${jti}`;
            await redis.del(key);
            return true;
        }

        // En PostgreSQL también permitir eliminar para admin/testing
        await pool.query(
            `DELETE FROM jwt_blacklist WHERE jti = $1::UUID`,
            [jti]
        );
        return true;
    } catch (error) {
        console.error('[Blacklist] Error removiendo token:', error.message);
        return false;
    }
}

/**
 * Revoca todos los tokens de un usuario
 * @param {string} userId - ID del usuario
 * @param {string} reason - Razón de revocación
 * @returns {Promise<number>} - Número de tokens revocados
 */
async function revokeAllUserTokens(userId, reason = 'cambio_password') {
    try {
        // Invalidar todas las sesiones activas del usuario
        const result = await pool.query(
            `UPDATE sesiones SET activa = FALSE, fin_sesion = CURRENT_TIMESTAMP, cerrada_por = $2
             WHERE usuario_id = $1 AND activa = TRUE
             RETURNING token_jwt_id`,
            [userId, reason]
        );

        const count = result.rowCount || 0;

        // Agregar cada JTI a la blacklist
        for (const row of result.rows) {
            if (row.token_jwt_id) {
                await addToBlacklist(row.token_jwt_id, '', {
                    userId,
                    reason,
                    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
                });
            }
        }

        return count;
    } catch (error) {
        console.error('[Blacklist] Error revocando tokens del usuario:', error.message);
        return 0;
    }
}

/**
 * Limpia tokens expirados de la blacklist
 * Redis lo hace automáticamente con TTL
 * @returns {Promise<number>} - Número de tokens limpiados
 */
async function cleanupExpiredTokens() {
    try {
        const result = await pool.query(
            `DELETE FROM jwt_blacklist WHERE expira_en <= CURRENT_TIMESTAMP`
        );

        const count = result.rowCount || 0;
        if (count > 0) {
            console.info('[Blacklist] Tokens expirados limpiados:', { count });
        }
        return count;
    } catch (error) {
        console.error('[Blacklist] Error limpiando tokens expirados:', error.message);
        return 0;
    }
}

/**
 * Obtiene estadísticas de la blacklist
 * @returns {Promise<Object>}
 */
async function getBlacklistStats() {
    try {
        const stats = {
            redis: null,
            postgres: null,
        };

        // Stats de Redis
        if (isRedisConnected()) {
            const redis = getRedisClient();
            const keys = await redis.keys(`${BLACKLIST_PREFIX}*`);
            stats.redis = {
                count: keys.length,
                connected: true,
            };
        } else {
            stats.redis = {
                count: 0,
                connected: false,
            };
        }

        // Stats de PostgreSQL
        const result = await pool.query(
            'SELECT COUNT(*) as count FROM jwt_blacklist WHERE expira_en > CURRENT_TIMESTAMP'
        );
        stats.postgres = {
            count: parseInt(result.rows[0]?.count || 0, 10),
        };

        return stats;
    } catch (error) {
        console.error('[Blacklist] Error obteniendo estadísticas:', error.message);
        return null;
    }
}

module.exports = {
    addToBlacklist,
    isTokenBlacklisted,
    removeFromBlacklist,
    revokeAllUserTokens,
    cleanupExpiredTokens,
    getBlacklistStats,
    hashToken,
};
