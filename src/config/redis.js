// =====================================================
// CLIENTE REDIS PARA BLACKLIST DE TOKENS JWT
// Diseño Secure by Design - ISO/IEC 27034
// =====================================================

const redis = require('redis');

let redisClient = null;
let isRedisAvailable = false;

/**
 * Inicializa el cliente de Redis
 */
async function initRedis() {
    try {
        redisClient = redis.createClient({
            socket: {
                host: process.env.REDIS_HOST || 'localhost',
                port: parseInt(process.env.REDIS_PORT || '6379', 10),
            },
            password: process.env.REDIS_PASSWORD || undefined,
            // Configuración de reintentos
            socket: {
                reconnectStrategy: (retries) => {
                    if (retries > 10) {
                        console.error('[Redis] Too many retries, giving up');
                        return new Error('Redis connection failed');
                    }
                    // Esperar 100ms * número de reintentos
                    return retries * 100;
                },
            },
        });

        redisClient.on('error', (err) => {
            console.error('[Redis] Error:', err);
            isRedisAvailable = false;
        });

        redisClient.on('connect', () => {
            console.info('[Redis] Connecting...');
        });

        redisClient.on('ready', () => {
            console.info('[Redis] Connected and ready');
            isRedisAvailable = true;
        });

        redisClient.on('reconnecting', () => {
            console.warn('[Redis] Reconnecting...');
            isRedisAvailable = false;
        });

        await redisClient.connect();

        return redisClient;
    } catch (error) {
        console.error('[Redis] Failed to initialize:', error);
        isRedisAvailable = false;
        return null;
    }
}

/**
 * Obtiene el cliente de Redis
 * @returns {Object|null} - Cliente de Redis o null si no está disponible
 */
function getRedisClient() {
    return redisClient;
}

/**
 * Verifica si Redis está disponible
 * @returns {boolean}
 */
function isRedisConnected() {
    return isRedisAvailable && redisClient && redisClient.isOpen;
}

/**
 * Cierra la conexión de Redis
 */
async function closeRedis() {
    if (redisClient) {
        await redisClient.quit();
        console.info('[Redis] Connection closed');
    }
}

module.exports = {
    initRedis,
    getRedisClient,
    isRedisConnected,
    closeRedis,
};
