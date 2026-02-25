// Servicio de pagos
// Implementa lógica de gestión de pagos con protección de datos sensibles

const { pool } = require('../config/db');
const crypto = require('crypto');

/**
 * Lista pagos (solo para administradores financieros)
 */
async function listPayments(page = 1, limit = 10, filters = {}) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT p.id, p.usuario_id, p.monto, p.moneda, p.metodo_pago, p.estado, p.fecha_pago, p.notas, p.created_at,
             u.email AS usuario_email, u.nombre AS usuario_nombre, u.apellido AS usuario_apellido
      FROM pagos p
      INNER JOIN usuarios u ON p.usuario_id = u.id
      WHERE p.deleted_at IS NULL
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.estado) {
      query += ` AND p.estado = $${paramIndex}`;
      params.push(filters.estado);
      paramIndex++;
    }

    if (filters.usuario_id) {
      query += ` AND p.usuario_id = $${paramIndex}`;
      params.push(filters.usuario_id);
      paramIndex++;
    }

    query += ` ORDER BY p.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM pagos p WHERE p.deleted_at IS NULL`;
    const countParams = [];
    if (filters.estado) {
      countQuery += ` AND p.estado = $1`;
      countParams.push(filters.estado);
    }
    if (filters.usuario_id) {
      countQuery += ` AND p.usuario_id = $${countParams.length + 1}`;
      countParams.push(filters.usuario_id);
    }
    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      payments: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } finally {
    client.release();
  }
}

/**
 * Lista pagos del usuario autenticado
 */
async function listMyPayments(userId, page = 1, limit = 10) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const offset = (page - 1) * limit;
    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE usuario_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const countResult = await client.query(
      `SELECT COUNT(*) FROM pagos WHERE usuario_id = $1 AND deleted_at IS NULL`,
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    await client.query('COMMIT');

    return {
      payments: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Crea un nuevo pago
 */
async function createPayment(paymentData, userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);
    await client.query(`SET LOCAL app.current_ip_address = '${(paymentData.ipAddress || '').replace(/'/g, "''")}'`);

    // ⚠️ SEGURIDAD: Encriptar datos sensibles con AES-256-GCM
    // La clave DEBE estar configurada en variables de entorno (validada en server.js)
    // Nunca usar valores por defecto para claves de encriptación
    const algorithm = 'aes-256-gcm';
    if (!process.env.ENCRYPTION_KEY) {
      throw new Error('ENCRYPTION_KEY no configurada. No se pueden encriptar datos sensibles.');
    }
    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'utf8');
    
    let encryptedTransaction = null;
    let encryptedReference = null;

    if (paymentData.numero_transaccion) {
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(algorithm, key, iv);
      let encrypted = cipher.update(paymentData.numero_transaccion, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      const authTag = cipher.getAuthTag();
      encryptedTransaction = iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
    }

    if (paymentData.referencia_pago) {
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(algorithm, key, iv);
      let encrypted = cipher.update(paymentData.referencia_pago, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      const authTag = cipher.getAuthTag();
      encryptedReference = iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
    }

    const result = await client.query(
      `INSERT INTO pagos (usuario_id, monto, moneda, metodo_pago, numero_transaccion, referencia_pago, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, usuario_id, monto, moneda, metodo_pago, estado, created_at`,
      [
        userId,
        paymentData.monto,
        paymentData.moneda || 'BOB',
        paymentData.metodo_pago,
        encryptedTransaction,
        encryptedReference,
        paymentData.estado || 'pendiente',
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene un pago por ID
 */
async function getPaymentById(paymentId, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE id = $1 AND deleted_at IS NULL`,
      [paymentId]
    );

    await client.query('COMMIT');

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene pagos pendientes del usuario
 */
async function getPendingPayments(userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE usuario_id = $1 AND estado = 'pendiente' AND deleted_at IS NULL
       ORDER BY created_at DESC`,
      [userId]
    );

    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene pagos al día (completados hoy)
 */
async function getTodayPayments(userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE usuario_id = $1 
         AND estado = 'completado' 
         AND DATE(fecha_pago) = CURRENT_DATE
         AND deleted_at IS NULL
       ORDER BY fecha_pago DESC`,
      [userId]
    );

    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene pagos recientes (últimos 30 días)
 */
async function getRecentPayments(userId, limit = 10) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE usuario_id = $1 
         AND created_at >= CURRENT_DATE - INTERVAL '30 days'
         AND deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT $2`,
      [userId, limit]
    );

    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Actualiza un pago
 */
async function updatePayment(paymentId, updateData, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS y auditoría
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    // Verificar que el pago existe y pertenece al usuario (o es admin)
    const existingPayment = await client.query(
      `SELECT usuario_id, estado FROM pagos WHERE id = $1 AND deleted_at IS NULL`,
      [paymentId]
    );

    if (existingPayment.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Pago no encontrado');
    }

    // Verificar permisos (usuario solo puede actualizar sus propios pagos pendientes, admin puede actualizar cualquier pago)
    const userRoles = await client.query(
      `SELECT r.nombre FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND r.deleted_at IS NULL`,
      [requesterId]
    );
    
    const isAdmin = userRoles.rows.some(r => 
      r.nombre === 'SUPER_ADMINISTRADOR' || r.nombre === 'ADMINISTRADOR_FINANCIERO'
    );

    if (!isAdmin && existingPayment.rows[0].usuario_id !== requesterId) {
      await client.query('COMMIT');
      throw new Error('No tiene permiso para actualizar este pago');
    }

    // Construir query de actualización
    const allowedFields = ['monto', 'moneda', 'metodo_pago', 'estado', 'fecha_pago', 'notas'];
    const updates = [];
    const values = [];
    let paramIndex = 1;

    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = $${paramIndex}`);
        values.push(updateData[field]);
        paramIndex++;
      }
    }

    if (updates.length === 0) {
      await client.query('COMMIT');
      throw new Error('No hay campos para actualizar');
    }

    values.push(paymentId);
    const query = `UPDATE pagos SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
                   WHERE id = $${paramIndex} AND deleted_at IS NULL 
                   RETURNING id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at`;

    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Pago no encontrado');
    }

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Soft delete de un pago (solo admin financiero)
 */
async function softDeletePayment(paymentId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE pagos 
       SET deleted_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, usuario_id, monto, estado`,
      [paymentId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Pago no encontrado');
    }

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene el valor actual de las acciones del campo ecuestre
 */
async function getAccionesCampoEcuestreValue() {
  const client = await pool.connect();
  
  try {
    // Obtener el valor de referencia (registro especial con id conocido)
    const result = await client.query(
      `SELECT valor_accion, fecha_ultima_actualizacion
       FROM acciones_campo_ecuestre
       WHERE id = '20000000-0000-0000-0000-000000000099'::UUID
         AND deleted_at IS NULL
       ORDER BY fecha_ultima_actualizacion DESC
       LIMIT 1`
    );

    if (result.rows.length === 0) {
      // Si no hay registro de referencia, buscar el último valor registrado
      const fallbackResult = await client.query(
        `SELECT valor_accion, fecha_ultima_actualizacion
         FROM acciones_campo_ecuestre
         WHERE deleted_at IS NULL
           AND valor_accion > 0
         ORDER BY fecha_ultima_actualizacion DESC
         LIMIT 1`
      );

      if (fallbackResult.rows.length === 0) {
        // Si no hay registros, retornar valor por defecto
        return {
          valor_accion: 0,
          fecha_ultima_actualizacion: null,
        };
      }

      return fallbackResult.rows[0];
    }

    return result.rows[0];
  } finally {
    client.release();
  }
}

/**
 * Obtiene la información de acciones del usuario
 */
async function getUserAcciones(userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const result = await client.query(
      `SELECT id, numero_acciones, valor_accion, valor_total, 
              fecha_adquisicion, fecha_ultima_actualizacion, notas
       FROM acciones_campo_ecuestre
       WHERE usuario_id = $1 AND deleted_at IS NULL
       ORDER BY fecha_ultima_actualizacion DESC
       LIMIT 1`,
      [userId]
    );

    await client.query('COMMIT');

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene todas las acciones de todos los usuarios (solo para administradores)
 */
async function getAllAcciones(page = 1, limit = 100) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    const result = await client.query(
      `SELECT 
        a.id, 
        a.usuario_id, 
        a.numero_acciones, 
        a.valor_accion, 
        a.valor_total,
        a.fecha_adquisicion, 
        a.fecha_ultima_actualizacion, 
        a.notas,
        u.email as usuario_email,
        u.nombre as usuario_nombre,
        u.apellido as usuario_apellido
       FROM acciones_campo_ecuestre a
       INNER JOIN usuarios u ON a.usuario_id = u.id
       WHERE a.deleted_at IS NULL
       ORDER BY a.fecha_ultima_actualizacion DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    // Contar total
    const countResult = await client.query(
      `SELECT COUNT(*) FROM acciones_campo_ecuestre WHERE deleted_at IS NULL`
    );
    const total = parseInt(countResult.rows[0].count);

    return {
      acciones: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } finally {
    client.release();
  }
}

/**
 * Obtiene el historial completo de pagos del usuario
 */
async function getPaymentHistory(userId, page = 1, limit = 20) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const offset = (page - 1) * limit;
    const result = await client.query(
      `SELECT id, usuario_id, monto, moneda, metodo_pago, estado, fecha_pago, notas, created_at
       FROM pagos 
       WHERE usuario_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const countResult = await client.query(
      `SELECT COUNT(*) FROM pagos WHERE usuario_id = $1 AND deleted_at IS NULL`,
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    await client.query('COMMIT');

    return {
      payments: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Actualiza el valor de las acciones del campo ecuestre
 */
async function updateAccionesCampoEcuestreValue(nuevoValor, updatedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${updatedBy}'`);

    // Actualizar el valor de referencia (usando admin_id como referencia)
    const adminId = '00000000-0000-0000-0000-000000000001';
    
    // Verificar si existe registro de referencia
    const checkResult = await client.query(
      `SELECT id FROM acciones_campo_ecuestre 
       WHERE id = '20000000-0000-0000-0000-000000000099'::UUID`
    );

    if (checkResult.rows.length === 0) {
      // Crear registro de referencia
      await client.query(
        `INSERT INTO acciones_campo_ecuestre (
          id, usuario_id, numero_acciones, valor_accion, valor_total,
          fecha_ultima_actualizacion, notas
        ) VALUES (
          '20000000-0000-0000-0000-000000000099'::UUID,
          $1, 0, $2, 0, CURRENT_TIMESTAMP, 'Valor de referencia actual'
        )`,
        [adminId, nuevoValor]
      );
    } else {
      // Actualizar valor existente
      await client.query(
        `UPDATE acciones_campo_ecuestre 
         SET valor_accion = $1, 
             valor_total = numero_acciones * $1,
             fecha_ultima_actualizacion = CURRENT_TIMESTAMP
         WHERE id = '20000000-0000-0000-0000-000000000099'::UUID`,
        [nuevoValor]
      );
    }

    // Actualizar valor_total de todas las acciones existentes
    await client.query(
      `UPDATE acciones_campo_ecuestre 
       SET valor_accion = $1,
           valor_total = numero_acciones * $1,
           fecha_ultima_actualizacion = CURRENT_TIMESTAMP
       WHERE deleted_at IS NULL`,
      [nuevoValor]
    );

    await client.query('COMMIT');

    // Retornar el nuevo valor
    return {
      valor_accion: nuevoValor,
      fecha_ultima_actualizacion: new Date(),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Crea o actualiza acciones para un usuario
 */
async function upsertUserAcciones(userId, numeroAcciones, valorAccion, fechaAdquisicion, notas, updatedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${updatedBy}'`);

    // Verificar si el usuario ya tiene acciones
    const existingResult = await client.query(
      `SELECT id FROM acciones_campo_ecuestre 
       WHERE usuario_id = $1 AND deleted_at IS NULL
       ORDER BY fecha_ultima_actualizacion DESC
       LIMIT 1`,
      [userId]
    );

    const valorTotal = numeroAcciones * valorAccion;

    if (existingResult.rows.length > 0) {
      // Actualizar acciones existentes
      await client.query(
        `UPDATE acciones_campo_ecuestre 
         SET numero_acciones = $1,
             valor_accion = $2,
             valor_total = $3,
             fecha_adquisicion = COALESCE($4, fecha_adquisicion),
             fecha_ultima_actualizacion = CURRENT_TIMESTAMP,
             notas = COALESCE($5, notas)
         WHERE id = $6`,
        [
          numeroAcciones,
          valorAccion,
          valorTotal,
          fechaAdquisicion,
          notas,
          existingResult.rows[0].id,
        ]
      );
    } else {
      // Crear nuevas acciones
      await client.query(
        `INSERT INTO acciones_campo_ecuestre (
          usuario_id, numero_acciones, valor_accion, valor_total,
          fecha_adquisicion, fecha_ultima_actualizacion, notas
        ) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, $6)`,
        [userId, numeroAcciones, valorAccion, valorTotal, fechaAdquisicion, notas]
      );
    }

    await client.query('COMMIT');

    // Retornar las acciones actualizadas
    const result = await client.query(
      `SELECT id, numero_acciones, valor_accion, valor_total,
              fecha_adquisicion, fecha_ultima_actualizacion, notas
       FROM acciones_campo_ecuestre
       WHERE usuario_id = $1 AND deleted_at IS NULL
       ORDER BY fecha_ultima_actualizacion DESC
       LIMIT 1`,
      [userId]
    );

    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene una acción del campo ecuestre por ID
 */
async function getAccionById(accionId, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const result = await client.query(
      `SELECT id, usuario_id, numero_acciones, valor_accion, valor_total, 
              fecha_adquisicion, fecha_ultima_actualizacion, notas, created_at
       FROM acciones_campo_ecuestre
       WHERE id = $1 AND deleted_at IS NULL`,
      [accionId]
    );

    await client.query('COMMIT');

    if (result.rows.length === 0) {
      return null;
    }

    // Verificar que el usuario puede ver esta acción (propia o es admin)
    const userRoles = await client.query(
      `SELECT r.nombre FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND r.deleted_at IS NULL`,
      [requesterId]
    );
    
    const isAdmin = userRoles.rows.some(r => 
      r.nombre === 'SUPER_ADMINISTRADOR' || r.nombre === 'ADMINISTRADOR_FINANCIERO'
    );

    if (!isAdmin && result.rows[0].usuario_id !== requesterId) {
      await client.query('COMMIT');
      throw new Error('No tiene permiso para ver esta acción');
    }

    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Soft delete de una acción del campo ecuestre (solo admin)
 */
async function softDeleteAccion(accionId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE acciones_campo_ecuestre 
       SET deleted_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, usuario_id, numero_acciones`,
      [accionId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Acción no encontrada');
    }

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  listPayments,
  listMyPayments,
  createPayment,
  getPaymentById,
  updatePayment,
  softDeletePayment,
  getPendingPayments,
  getTodayPayments,
  getRecentPayments,
  getAccionesCampoEcuestreValue,
  getUserAcciones,
  getAccionById,
  softDeleteAccion,
  getAllAcciones,
  getPaymentHistory,
  updateAccionesCampoEcuestreValue,
  upsertUserAcciones,
};
