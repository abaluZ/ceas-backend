// Servicio de reservas
// Implementa lógica de gestión de reservas

const { pool } = require('../config/db');
const { randomUUID: uuidv4 } = require('crypto');

/**
 * Lista reservas del usuario autenticado
 */
async function listMyReservations(userId, page = 1, limit = 10) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const offset = (page - 1) * limit;
    const result = await client.query(
      `SELECT r.id, r.usuario_id, r.servicio_id, r.fecha_reserva, r.fecha_fin, 
              r.estado, r.numero_personas, r.notas, r.created_at,
              s.nombre as servicio_nombre, s.categoria as servicio_categoria
       FROM reservas r
       INNER JOIN servicios s ON r.servicio_id = s.id
       WHERE r.usuario_id = $1 AND r.deleted_at IS NULL
       ORDER BY r.fecha_reserva DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const countResult = await client.query(
      `SELECT COUNT(*) FROM reservas WHERE usuario_id = $1 AND deleted_at IS NULL`,
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    await client.query('COMMIT');

    return {
      reservations: result.rows,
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
 * Lista todas las reservas (solo para administradores)
 */
async function listReservations(page = 1, limit = 10, filters = {}) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT r.id, r.usuario_id, r.servicio_id, r.fecha_reserva, r.fecha_fin, 
             r.estado, r.numero_personas, r.created_at,
             s.nombre as servicio_nombre, s.categoria as servicio_categoria,
             u.email as usuario_email, u.nombre as usuario_nombre
      FROM reservas r
      INNER JOIN servicios s ON r.servicio_id = s.id
      INNER JOIN usuarios u ON r.usuario_id = u.id
      WHERE r.deleted_at IS NULL
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.estado) {
      query += ` AND r.estado = $${paramIndex}`;
      params.push(filters.estado);
      paramIndex++;
    }

    if (filters.servicio_id) {
      query += ` AND r.servicio_id = $${paramIndex}`;
      params.push(filters.servicio_id);
      paramIndex++;
    }

    query += ` ORDER BY r.fecha_reserva DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM reservas WHERE deleted_at IS NULL`;
    const countParams = [];
    if (filters.estado) {
      countQuery += ` AND estado = $1`;
      countParams.push(filters.estado);
    }
    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      reservations: result.rows,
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
 * Crea una nueva reserva
 */
async function createReservation(reservationData, userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    // Verificar que el servicio existe y está activo
    const serviceResult = await client.query(
      `SELECT id, capacidad_maxima FROM servicios 
       WHERE id = $1 AND activo = TRUE AND deleted_at IS NULL`,
      [reservationData.servicio_id]
    );

    if (serviceResult.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Servicio no encontrado o inactivo');
    }

    const service = serviceResult.rows[0];

    // Verificar capacidad si aplica
    if (service.capacidad_maxima && reservationData.numero_personas > service.capacidad_maxima) {
      await client.query('COMMIT');
      throw new Error(`El servicio tiene una capacidad máxima de ${service.capacidad_maxima} personas`);
    }

    const reservationId = uuidv4();
    const result = await client.query(
      `INSERT INTO reservas (id, usuario_id, servicio_id, fecha_reserva, fecha_fin, 
                             estado, numero_personas, notas)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, usuario_id, servicio_id, fecha_reserva, fecha_fin, estado, 
                 numero_personas, created_at`,
      [
        reservationId,
        userId,
        reservationData.servicio_id,
        reservationData.fecha_reserva,
        reservationData.fecha_fin || null,
        reservationData.estado || 'pendiente',
        reservationData.numero_personas || 1,
        reservationData.notas || null,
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
 * Obtiene una reserva por ID
 */
async function getReservationById(reservationId, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const result = await client.query(
      `SELECT r.id, r.usuario_id, r.servicio_id, r.fecha_reserva, r.fecha_fin, 
              r.estado, r.numero_personas, r.notas, r.created_at, r.updated_at,
              s.nombre as servicio_nombre, s.categoria as servicio_categoria
       FROM reservas r
       INNER JOIN servicios s ON r.servicio_id = s.id
       WHERE r.id = $1 AND r.deleted_at IS NULL`,
      [reservationId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      return null;
    }

    // Verificar permisos (usuario puede ver su propia reserva o ser admin)
    const userRoles = await client.query(
      `SELECT r.nombre FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND r.deleted_at IS NULL`,
      [requesterId]
    );
    
    const isAdmin = userRoles.rows.some(r => 
      r.nombre === 'SUPER_ADMINISTRADOR' || r.nombre.includes('ADMINISTRADOR')
    );

    if (!isAdmin && result.rows[0].usuario_id !== requesterId) {
      await client.query('COMMIT');
      throw new Error('No tiene permiso para ver esta reserva');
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
 * Actualiza una reserva
 */
async function updateReservation(reservationId, updateData, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    // Verificar que la reserva existe
    const existingReservation = await client.query(
      `SELECT usuario_id, estado FROM reservas WHERE id = $1 AND deleted_at IS NULL`,
      [reservationId]
    );

    if (existingReservation.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Reserva no encontrada');
    }

    // Verificar permisos (usuario solo puede actualizar sus propias reservas pendientes, admin puede actualizar cualquier reserva)
    const userRoles = await client.query(
      `SELECT r.nombre FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND r.deleted_at IS NULL`,
      [requesterId]
    );
    
    const isAdmin = userRoles.rows.some(r => 
      r.nombre === 'SUPER_ADMINISTRADOR' || r.nombre.includes('ADMINISTRADOR')
    );

    if (!isAdmin && existingReservation.rows[0].usuario_id !== requesterId) {
      await client.query('COMMIT');
      throw new Error('No tiene permiso para actualizar esta reserva');
    }

    // Construir query de actualización
    const allowedFields = ['fecha_reserva', 'fecha_fin', 'estado', 'numero_personas', 'notas'];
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

    values.push(reservationId);
    const query = `UPDATE reservas SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
                   WHERE id = $${paramIndex} AND deleted_at IS NULL 
                   RETURNING id, usuario_id, servicio_id, fecha_reserva, fecha_fin, estado, numero_personas, notas, created_at`;

    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Reserva no encontrada');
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
 * Soft delete de una reserva (solo admin)
 */
async function softDeleteReservation(reservationId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE reservas 
       SET deleted_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, usuario_id, servicio_id, estado`,
      [reservationId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Reserva no encontrada');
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
 * Cancela una reserva
 */
async function cancelReservation(reservationId, userId, isAdmin = false) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    // Verificar que la reserva existe y pertenece al usuario (o es admin)
    const reservationResult = await client.query(
      `SELECT id, usuario_id, estado FROM reservas 
       WHERE id = $1 AND deleted_at IS NULL`,
      [reservationId]
    );

    if (reservationResult.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Reserva no encontrada');
    }

    const reservation = reservationResult.rows[0];

    if (!isAdmin && reservation.usuario_id !== userId) {
      await client.query('COMMIT');
      throw new Error('No tiene permiso para cancelar esta reserva');
    }

    if (reservation.estado === 'cancelada') {
      await client.query('COMMIT');
      throw new Error('La reserva ya está cancelada');
    }

    if (reservation.estado === 'completada') {
      await client.query('COMMIT');
      throw new Error('No se puede cancelar una reserva completada');
    }

    const result = await client.query(
      `UPDATE reservas 
       SET estado = 'cancelada', updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, estado`,
      [reservationId]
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

module.exports = {
  listMyReservations,
  listReservations,
  getReservationById,
  createReservation,
  updateReservation,
  cancelReservation,
  softDeleteReservation,
};
