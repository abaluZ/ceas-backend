// Servicio de publicaciones
// Implementa lógica de gestión de publicaciones

const { pool } = require('../config/db');
const { randomUUID: uuidv4 } = require('crypto');

/**
 * Lista publicaciones públicas
 */
async function listPublications(page = 1, limit = 10, filters = {}) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT id, titulo, contenido, tipo, autor_id, categoria, imagen_url, 
             fecha_publicacion, estado, visibilidad, created_at
      FROM publicaciones 
      WHERE estado = 'publicada' AND deleted_at IS NULL
        AND (visibilidad = 'publica' OR fecha_expiracion IS NULL OR fecha_expiracion > CURRENT_TIMESTAMP)
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.tipo) {
      query += ` AND tipo = $${paramIndex}`;
      params.push(filters.tipo);
      paramIndex++;
    }

    if (filters.categoria) {
      query += ` AND categoria = $${paramIndex}`;
      params.push(filters.categoria);
      paramIndex++;
    }

    query += ` ORDER BY fecha_publicacion DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM publicaciones 
                      WHERE estado = 'publicada' AND deleted_at IS NULL`;
    const countParams = [];
    if (filters.tipo) {
      countQuery += ` AND tipo = $1`;
      countParams.push(filters.tipo);
    }
    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      publications: result.rows,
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
 * Obtiene una publicación por ID
 */
async function getPublicationById(publicationId) {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT id, titulo, contenido, tipo, autor_id, categoria, imagen_url, 
              fecha_publicacion, fecha_expiracion, estado, visibilidad, created_at
       FROM publicaciones 
       WHERE id = $1 AND deleted_at IS NULL`,
      [publicationId]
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
 * Crea una nueva publicación
 */
async function createPublication(publicationData, authorId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${authorId}'`);

    const publicationId = uuidv4();
    const result = await client.query(
      `INSERT INTO publicaciones (id, titulo, contenido, tipo, autor_id, categoria, 
                                 imagen_url, fecha_publicacion, fecha_expiracion, estado, visibilidad)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, titulo, contenido, tipo, autor_id, categoria, imagen_url, 
                 fecha_publicacion, estado, visibilidad, created_at`,
      [
        publicationId,
        publicationData.titulo,
        publicationData.contenido,
        publicationData.tipo,
        authorId,
        publicationData.categoria || null,
        publicationData.imagen_url || null,
        publicationData.fecha_publicacion || new Date(),
        publicationData.fecha_expiracion || null,
        publicationData.estado || 'borrador',
        publicationData.visibilidad || 'publica',
      ]
    );

    // Si la visibilidad es por_rol, asignar roles
    if (publicationData.visibilidad === 'por_rol' && publicationData.roles && publicationData.roles.length > 0) {
      for (const rolId of publicationData.roles) {
        await client.query(
          `INSERT INTO publicaciones_roles (publicacion_id, rol_id)
           VALUES ($1, $2)`,
          [publicationId, rolId]
        );
      }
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
 * Actualiza una publicación
 */
async function updatePublication(publicationId, updateData, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const allowedFields = ['titulo', 'contenido', 'categoria', 'imagen_url', 'estado', 'visibilidad', 'fecha_expiracion'];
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

    values.push(publicationId);
    const query = `UPDATE publicaciones SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
                   WHERE id = $${paramIndex} AND deleted_at IS NULL RETURNING *`;

    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Publicación no encontrada');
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
 * Soft delete de una publicación
 */
async function softDeletePublication(publicationId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE publicaciones 
       SET deleted_at = CURRENT_TIMESTAMP, estado = 'archivada'
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, titulo`,
      [publicationId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Publicación no encontrada');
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
  listPublications,
  getPublicationById,
  createPublication,
  updatePublication,
  softDeletePublication,
};
