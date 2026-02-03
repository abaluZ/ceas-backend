// =====================================================
// SERVICIO DE BLACKLIST DE TOKENS JWT CON REDIS
// Diseño Secure by Design - ISO/IEC 27034
// Fallback a PostgreSQL si Redis no está disponible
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

            // Guardar en Redis con TTL automático
            await redis.setEx(key, ttl, JSON.stringify({
                jti,
                tokenHash,
                userId,
                reason,
                revokedBy,
                revokedAt: new Date().toISOString(),
            }));

            console.info('[Blacklist][Redis] Token agregado:', { jti, ttl });
            return true;
        }

        // Fallback a PostgreSQL
        console.warn('[Blacklist] Redis no disponible, usando PostgreSQL');
        await pool.query(
            `SELECT revocar_token_jwt($1, $2, $3, $4, $5, $6)`,
            [jti, userId, tokenHash, expiresAt, reason, revokedBy]
        );

        console.info('[Blacklist][PostgreSQL] Token agregado:', { jti });
        return true;
    } catch (error) {
        console.error('[Blacklist] Error agregando token:', error);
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

        // Fallback a PostgreSQL
        const result = await pool.query(
            'SELECT token_esta_revocado($1) as revocado',
            [jti]
        );

        return result.rows[0]?.revocado || false;
    } catch (error) {
        console.error('[Blacklist] Error verificando token:', error);
        // Por seguridad, si hay error asumimos que está revocado
        return true;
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

            console.info('[Blacklist][Redis] Token removido:', { jti });
            return true;
        }

        // PostgreSQL no permite eliminar de blacklist por diseño de seguridad
        console.warn('[Blacklist] No se puede remover de PostgreSQL blacklist');
        return false;
    } catch (error) {
        console.error('[Blacklist] Error removiendo token:', error);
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
        // En PostgreSQL, usar la función específica
        const result = await pool.query(
            'SELECT revocar_todos_tokens_usuario($1, $2) as count',
            [userId, reason]
        );

        const count = result.rows[0]?.count || 0;
        console.info('[Blacklist] Todos los tokens del usuario revocados:', { userId, count });

        // Si usamos Redis, también limpiar las sesiones activas
        // (esto requeriría mantener un índice de JTIs por usuario)

        return count;
    } catch (error) {
        console.error('[Blacklist] Error revocando tokens del usuario:', error);
        return 0;
    }
}

/**
 * Limpia tokens expirados de la blacklist (solo PostgreSQL)
 * Redis lo hace automáticamente con TTL
 * @returns {Promise<number>} - Número de tokens limpiados
 */
async function cleanupExpiredTokens() {
    try {
        const result = await pool.query(
            'SELECT limpiar_jwt_blacklist_expirados() as count'
        );

        const count = result.rows[0]?.count || 0;
        console.info('[Blacklist] Tokens expirados limpiados:', { count });

        return count;
    } catch (error) {
        console.error('[Blacklist] Error limpiando tokens expirados:', error);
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
        console.error('[Blacklist] Error obteniendo estadísticas:', error);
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
