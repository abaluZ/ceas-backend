// Servicio de servicios
// Implementa lógica de gestión de servicios (deportivos, hoteles, comedores, salones)

const { pool } = require('../config/db');
const { randomUUID: uuidv4 } = require('crypto');

/**
 * Lista servicios activos
 */
async function listServices(categoria = null) {
  const client = await pool.connect();
  
  try {
    let query = `
      SELECT id, nombre, descripcion, categoria, precio, moneda, duracion_minutos, 
             capacidad_maxima, activo, created_at
      FROM servicios 
      WHERE activo = TRUE AND deleted_at IS NULL
    `;
    const params = [];

    if (categoria) {
      query += ` AND categoria = $1`;
      params.push(categoria);
    }

    query += ` ORDER BY nombre ASC`;

    const result = await client.query(query, params);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Crea un nuevo servicio
 */
async function createService(serviceData, createdBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${createdBy}'`);

    const serviceId = uuidv4();
    const result = await client.query(
      `INSERT INTO servicios (id, nombre, descripcion, categoria, precio, moneda, 
                              duracion_minutos, capacidad_maxima, administrador_responsable, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, nombre, descripcion, categoria, precio, moneda, duracion_minutos, 
                 capacidad_maxima, activo, created_at`,
      [
        serviceId,
        serviceData.nombre,
        serviceData.descripcion || null,
        serviceData.categoria,
        serviceData.precio,
        serviceData.moneda || 'BOB',
        serviceData.duracion_minutos || null,
        serviceData.capacidad_maxima || null,
        createdBy,
        serviceData.activo !== undefined ? serviceData.activo : true,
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
 * Obtiene un servicio por ID
 */
async function getServiceById(serviceId) {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT id, nombre, descripcion, categoria, precio, moneda, duracion_minutos, 
              capacidad_maxima, activo, created_at, updated_at
       FROM servicios 
       WHERE id = $1 AND deleted_at IS NULL`,
      [serviceId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } finally {
    client.release();
  }
}

/**
 * Actualiza un servicio
 */
async function updateService(serviceId, updateData, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const allowedFields = ['nombre', 'descripcion', 'precio', 'duracion_minutos', 'capacidad_maxima', 'activo'];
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

    values.push(serviceId);
    const query = `UPDATE servicios SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
                   WHERE id = $${paramIndex} AND deleted_at IS NULL RETURNING *`;

    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Servicio no encontrado');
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
 * Soft delete de un servicio
 */
async function softDeleteService(serviceId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE servicios 
       SET deleted_at = CURRENT_TIMESTAMP, activo = FALSE
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, nombre`,
      [serviceId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Servicio no encontrado');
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
  listServices,
  getServiceById,
  createService,
  updateService,
  softDeleteService,
};
