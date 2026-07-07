// Servicio de usuarios
// Implementa lógica de gestión de usuarios con RBAC y soft delete

const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const { randomUUID: uuidv4 } = require('crypto');

/**
 * Obtiene el perfil del usuario autenticado
 */
async function getMyProfile(userId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS
    // SET LOCAL no acepta parámetros, usar interpolación segura
    await client.query(`SET LOCAL app.current_user_id = '${userId}'`);

    const result = await client.query(
      `SELECT id, email, nombre, apellido, telefono, activo, email_verificado, created_at
       FROM usuarios 
       WHERE id = $1 AND deleted_at IS NULL`,
      [userId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      return null;
    }

    // Obtener roles
    const rolesResult = await client.query(
      `SELECT r.nombre, r.nivel_prioridad
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND ur.deleted_at IS NULL
         AND r.activo = TRUE AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [userId]
    );

    const user = result.rows[0];
    user.roles = rolesResult.rows.map(row => row.nombre);

    await client.query('COMMIT');
    return user;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Lista usuarios (solo para super administradores)
 */
async function listUsers(page = 1, limit = 10, search = '') {
  const client = await pool.connect();
  
  try {
    const offset = (page - 1) * limit;
    let query = `
      SELECT id, email, nombre, apellido, telefono, activo, email_verificado, created_at
      FROM usuarios 
      WHERE deleted_at IS NULL
    `;
    const params = [];
    
    if (search) {
      query += ` AND (email ILIKE $1 OR nombre ILIKE $1 OR apellido ILIKE $1)`;
      params.push(`%${search}%`);
    }
    
    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    
    // Obtener roles para cada usuario
    const userIds = result.rows.map(row => row.id);
    let usersWithRoles = result.rows;
    
    if (userIds.length > 0) {
      const rolesResult = await client.query(
        `SELECT ur.usuario_id, r.nombre, r.nivel_prioridad
         FROM usuarios_roles ur
         INNER JOIN roles r ON ur.rol_id = r.id
         WHERE ur.usuario_id = ANY($1::uuid[])
           AND ur.activo = TRUE 
           AND ur.deleted_at IS NULL
           AND r.activo = TRUE 
           AND r.deleted_at IS NULL
         ORDER BY ur.usuario_id, r.nivel_prioridad DESC`
      , [userIds]);
      
      // Agrupar roles por usuario
      const rolesByUser = {};
      rolesResult.rows.forEach(row => {
        if (!rolesByUser[row.usuario_id]) {
          rolesByUser[row.usuario_id] = [];
        }
        rolesByUser[row.usuario_id].push(row.nombre);
      });
      
      // Agregar roles a cada usuario
      usersWithRoles = result.rows.map(user => ({
        ...user,
        roles: rolesByUser[user.id] || []
      }));
    }
    
    // Contar total
    let countQuery = `SELECT COUNT(*) FROM usuarios WHERE deleted_at IS NULL`;
    const countParams = [];
    if (search) {
      countQuery += ` AND (email ILIKE $1 OR nombre ILIKE $1 OR apellido ILIKE $1)`;
      countParams.push(`%${search}%`);
    }
    const countResult = await client.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    return {
      users: usersWithRoles,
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
 * Obtiene un usuario por ID
 */
async function getUserById(userId, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    const result = await client.query(
      `SELECT id, email, nombre, apellido, telefono, activo, email_verificado, created_at
       FROM usuarios 
       WHERE id = $1 AND deleted_at IS NULL`,
      [userId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      return null;
    }

    // Obtener roles
    const rolesResult = await client.query(
      `SELECT r.nombre, r.nivel_prioridad
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.activo = TRUE AND ur.deleted_at IS NULL
         AND r.activo = TRUE AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [userId]
    );

    const user = result.rows[0];
    user.roles = rolesResult.rows.map(row => row.nombre);

    await client.query('COMMIT');
    return user;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Crea un nuevo usuario
 */
async function createUser(userData, createdBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Verificar que el email no exista
    const existingUser = await client.query(
      `SELECT id FROM usuarios WHERE email = $1 AND deleted_at IS NULL`,
      [userData.email]
    );

    if (existingUser.rows.length > 0) {
      await client.query('COMMIT');
      throw new Error('El email ya está registrado');
    }

    // Hash de contraseña
    const passwordHash = await bcrypt.hash(userData.password, 10);

    // Crear usuario
    const userId = uuidv4();
    const result = await client.query(
      `INSERT INTO usuarios (id, email, password_hash, nombre, apellido, telefono, activo, email_verificado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, email, nombre, apellido, telefono, activo, created_at`,
      [
        userId,
        userData.email,
        passwordHash,
        userData.nombre,
        userData.apellido,
        userData.telefono || null,
        userData.activo !== undefined ? userData.activo : true,
        false,
      ]
    );

    // Asignar rol si se proporciona
    if (userData.rolId) {
      await client.query(
        `INSERT INTO usuarios_roles (usuario_id, rol_id, asignado_por, activo)
         VALUES ($1, $2, $3, TRUE)`,
        [userId, userData.rolId, createdBy]
      );
    }

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${createdBy}'`);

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
 * Actualiza un usuario
 */
async function updateUser(userId, updateData, requesterId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para RLS
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

    // Verificar que el usuario existe
    const existingUser = await client.query(
      `SELECT id FROM usuarios WHERE id = $1 AND deleted_at IS NULL`,
      [userId]
    );

    if (existingUser.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Usuario no encontrado');
    }

    // Construir query de actualización
    const allowedFields = ['nombre', 'apellido', 'telefono'];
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

    values.push(userId);
    const query = `UPDATE usuarios SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${paramIndex} AND deleted_at IS NULL RETURNING *`;

    const result = await client.query(query, values);

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${requesterId}'`);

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
 * Soft delete de un usuario
 */
async function softDeleteUser(userId, deletedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${deletedBy}'`);

    const result = await client.query(
      `UPDATE usuarios 
       SET deleted_at = CURRENT_TIMESTAMP, activo = FALSE
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email`,
      [userId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Usuario no encontrado');
    }

    // Revocar todos los tokens del usuario
    await client.query(
      `UPDATE refresh_tokens SET revocado = TRUE WHERE usuario_id = $1`,
      [userId]
    );

    // Cerrar todas las sesiones
    await client.query(
      `UPDATE sesiones 
       SET fin_sesion = CURRENT_TIMESTAMP, activa = FALSE, cerrada_por = 'sistema'
       WHERE usuario_id = $1 AND activa = TRUE`,
      [userId]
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
 * Deshabilita un usuario (no lo elimina)
 */
async function disableUser(userId, disabledBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${disabledBy}'`);

    const result = await client.query(
      `UPDATE usuarios 
       SET activo = FALSE, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email, nombre, apellido, activo`,
      [userId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Usuario no encontrado');
    }

    // Revocar todos los tokens del usuario
    await client.query(
      `UPDATE refresh_tokens SET revocado = TRUE WHERE usuario_id = $1`,
      [userId]
    );

    // Cerrar todas las sesiones
    await client.query(
      `UPDATE sesiones 
       SET fin_sesion = CURRENT_TIMESTAMP, activa = FALSE, cerrada_por = 'sistema'
       WHERE usuario_id = $1 AND activa = TRUE`,
      [userId]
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
 * Habilita un usuario
 */
async function enableUser(userId, enabledBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${enabledBy}'`);

    const result = await client.query(
      `UPDATE usuarios 
       SET activo = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email, nombre, apellido, activo`,
      [userId]
    );

    if (result.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Usuario no encontrado');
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
 * Actualiza el rol de un usuario (reemplaza rol actual)
 */
async function updateUserRole(userId, rolId, updatedBy) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    // Establecer contexto para auditoría
    await client.query(`SET LOCAL app.current_user_id = '${updatedBy}'`);

    // Verificar que el usuario existe
    const existingUser = await client.query(
      `SELECT id FROM usuarios WHERE id = $1 AND deleted_at IS NULL`,
      [userId]
    );

    if (existingUser.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Usuario no encontrado');
    }

    // Verificar que el rol existe
    const existingRole = await client.query(
      `SELECT id, nombre FROM roles WHERE id = $1 AND deleted_at IS NULL`,
      [rolId]
    );

    if (existingRole.rows.length === 0) {
      await client.query('COMMIT');
      throw new Error('Rol no encontrado');
    }

    // Desactivar roles anteriores
    await client.query(
      `UPDATE usuarios_roles 
       SET activo = FALSE, updated_at = CURRENT_TIMESTAMP
       WHERE usuario_id = $1 AND activo = TRUE AND deleted_at IS NULL`,
      [userId]
    );

    // Verificar si ya existe una asignación para este rol
    const existingAssignment = await client.query(
      `SELECT id FROM usuarios_roles 
       WHERE usuario_id = $1 AND rol_id = $2 AND deleted_at IS NULL`,
      [userId, rolId]
    );

    if (existingAssignment.rows.length > 0) {
      // Reactivar la asignación existente
      await client.query(
        `UPDATE usuarios_roles 
         SET activo = TRUE, asignado_por = $3, updated_at = CURRENT_TIMESTAMP
         WHERE usuario_id = $1 AND rol_id = $2 AND deleted_at IS NULL`,
        [userId, rolId, updatedBy]
      );
    } else {
      // Crear nueva asignación
      await client.query(
        `INSERT INTO usuarios_roles (usuario_id, rol_id, asignado_por, activo)
         VALUES ($1, $2, $3, TRUE)`,
        [userId, rolId, updatedBy]
      );
    }

    await client.query('COMMIT');

    // Retornar usuario actualizado con su nuevo rol
    return {
      userId,
      rolId,
      rolNombre: existingRole.rows[0].nombre,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Obtiene los roles de un usuario
 */
async function getUserRoles(userId) {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT r.id, r.nombre, r.descripcion, r.nivel_prioridad, ur.activo, ur.created_at
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       WHERE ur.usuario_id = $1 AND ur.deleted_at IS NULL
         AND r.deleted_at IS NULL
       ORDER BY r.nivel_prioridad DESC`,
      [userId]
    );

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Obtiene los permisos de un usuario (consolidados desde sus roles)
 */
async function getUserPermissions(userId) {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT DISTINCT p.id, p.nombre, p.descripcion, p.recurso, p.accion
       FROM usuarios_roles ur
       INNER JOIN roles r ON ur.rol_id = r.id
       INNER JOIN roles_permisos rp ON r.id = rp.rol_id
       INNER JOIN permisos p ON rp.permiso_id = p.id
       WHERE ur.usuario_id = $1 
         AND ur.activo = TRUE 
         AND ur.deleted_at IS NULL
         AND r.activo = TRUE 
         AND r.deleted_at IS NULL
         AND p.deleted_at IS NULL
       ORDER BY p.recurso, p.accion`,
      [userId]
    );

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Obtiene todos los roles disponibles
 */
async function getAllRoles() {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT id, nombre, descripcion, nivel_prioridad, activo, created_at
       FROM roles
       WHERE deleted_at IS NULL
       ORDER BY nivel_prioridad DESC, nombre ASC`
    );

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Obtiene todos los permisos disponibles
 */
async function getAllPermissions() {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT id, nombre, descripcion, recurso, accion, created_at
       FROM permisos
       WHERE deleted_at IS NULL
       ORDER BY recurso, accion`
    );

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Cambia la contraseña del usuario autenticado
 * Verifica la contraseña actual antes de actualizar
 */
async function changePassword(userId, currentPassword, newPassword) {
  const client = await pool.connect();
  try {
    // Obtener hash actual
    const result = await client.query(
      `SELECT password_hash FROM usuarios WHERE id = $1 AND deleted_at IS NULL AND activo = TRUE`,
      [userId]
    );
    if (result.rows.length === 0) throw new Error('Usuario no encontrado');

    const valid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!valid) throw new Error('Contraseña actual incorrecta');

    const newHash = await bcrypt.hash(newPassword, 10);
    await client.query(
      `UPDATE usuarios SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [newHash, userId]
    );
  } finally {
    client.release();
  }
}

module.exports = {
  getMyProfile,
  listUsers,
  getUserById,
  createUser,
  updateUser,
  softDeleteUser,
  disableUser,
  enableUser,
  updateUserRole,
  getUserRoles,
  getUserPermissions,
  changePassword,
  getAllRoles,
  getAllPermissions,
};
