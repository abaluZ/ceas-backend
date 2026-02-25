// Servicio de auditoría
// Implementa consultas de logs de auditoría y sesiones

const { pool } = require('../config/db');

/**
 * Lista logs de auditoría
 */
async function listAuditLogs(page = 1, limit = 50, filters = {}) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT id, usuario_id, accion, entidad, entidad_id, ip_address, 
             resultado, mensaje_error, timestamp
      FROM logs_auditoria 
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.entidad) {
      query += ` AND entidad = $${paramIndex}`;
      params.push(filters.entidad);
      paramIndex++;
    }

    if (filters.usuario_id) {
      query += ` AND usuario_id = $${paramIndex}`;
      params.push(filters.usuario_id);
      paramIndex++;
    }

    if (filters.accion) {
      query += ` AND accion = $${paramIndex}`;
      params.push(filters.accion);
      paramIndex++;
    }

    if (filters.resultado) {
      query += ` AND resultado = $${paramIndex}`;
      params.push(filters.resultado);
      paramIndex++;
    }

    if (filters.fecha_desde) {
      query += ` AND timestamp >= $${paramIndex}`;
      params.push(filters.fecha_desde);
      paramIndex++;
    }

    if (filters.fecha_hasta) {
      query += ` AND timestamp <= $${paramIndex}`;
      params.push(filters.fecha_hasta);
      paramIndex++;
    }

    query += ` ORDER BY timestamp DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM logs_auditoria WHERE 1=1`;
    const countParams = [];
    let countParamIndex = 1;
    
    if (filters.entidad) {
      countQuery += ` AND entidad = $${countParamIndex}`;
      countParams.push(filters.entidad);
      countParamIndex++;
    }
    if (filters.usuario_id) {
      countQuery += ` AND usuario_id = $${countParamIndex}`;
      countParams.push(filters.usuario_id);
      countParamIndex++;
    }
    if (filters.accion) {
      countQuery += ` AND accion = $${countParamIndex}`;
      countParams.push(filters.accion);
      countParamIndex++;
    }
    if (filters.resultado) {
      countQuery += ` AND resultado = $${countParamIndex}`;
      countParams.push(filters.resultado);
      countParamIndex++;
    }
    if (filters.fecha_desde) {
      countQuery += ` AND timestamp >= $${countParamIndex}`;
      countParams.push(filters.fecha_desde);
      countParamIndex++;
    }
    if (filters.fecha_hasta) {
      countQuery += ` AND timestamp <= $${countParamIndex}`;
      countParams.push(filters.fecha_hasta);
      countParamIndex++;
    }

    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      logs: result.rows,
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
 * Lista sesiones activas
 */
async function listSessions(page = 1, limit = 50, filters = {}) {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT s.id, s.usuario_id, s.token_jwt_id, s.ip_address, s.user_agent, 
             s.dispositivo, s.inicio_sesion, s.fin_sesion, s.activa, s.cerrada_por,
             u.email, u.nombre, u.apellido
      FROM sesiones s
      INNER JOIN usuarios u ON s.usuario_id = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (filters.usuario_id) {
      query += ` AND s.usuario_id = $${paramIndex}`;
      params.push(filters.usuario_id);
      paramIndex++;
    }

    if (filters.activa !== undefined) {
      query += ` AND s.activa = $${paramIndex}`;
      params.push(filters.activa);
      paramIndex++;
    }

    query += ` ORDER BY s.inicio_sesion DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM sesiones WHERE 1=1`;
    const countParams = [];
    if (filters.usuario_id) {
      countQuery += ` AND usuario_id = $1`;
      countParams.push(filters.usuario_id);
    }
    if (filters.activa !== undefined) {
      countQuery += ` AND activa = $${countParams.length + 1}`;
      countParams.push(filters.activa);
    }
    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      sessions: result.rows,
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

module.exports = {
  listAuditLogs,
  listSessions,
};
