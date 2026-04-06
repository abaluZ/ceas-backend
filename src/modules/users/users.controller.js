// Controlador de usuarios
// Endpoints alineados con Secure by Design: mínimo privilegio, soft delete, sin fuga de datos sensibles

const { validationResult } = require('express-validator');
const userService = require('../../services/user.service');

async function getMe(req, res, next) {
  try {
    const userId = req.user.id;
    const user = await userService.getMyProfile(userId);

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    return res.status(200).json(user);
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || '';

    const result = await userService.listUsers(page, limit, search);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getUserById(req, res, next) {
  try {
    const { id } = req.params;
    const requesterId = req.user.id;

    const user = await userService.getUserById(id, requesterId);

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    return res.status(200).json(user);
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const createdBy = req.user.id;
    const userData = {
      email: req.body.email,
      password: req.body.password,
      nombre: req.body.nombre,
      apellido: req.body.apellido,
      telefono: req.body.telefono,
      activo: req.body.activo,
      rolId: req.body.rolId,
    };

    const user = await userService.createUser(userData, createdBy);

    return res.status(201).json({
      message: 'Usuario creado exitosamente',
      user,
    });
  } catch (err) {
    if (err.message.includes('ya está registrado')) {
      return res.status(409).json({ error: err.message });
    }
    return next(err);
  }
}

async function updateUser(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const requesterId = req.user.id;
    const updateData = {
      nombre: req.body.nombre,
      apellido: req.body.apellido,
      telefono: req.body.telefono,
    };

    const user = await userService.updateUser(id, updateData, requesterId);

    return res.status(200).json({
      message: 'Usuario actualizado exitosamente',
      user,
    });
  } catch (err) {
    if (err.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeleteUser(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const user = await userService.softDeleteUser(id, deletedBy);

    return res.status(200).json({
      message: 'Usuario eliminado exitosamente',
      user,
    });
  } catch (err) {
    if (err.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function disableUser(req, res, next) {
  try {
    const { id } = req.params;
    const disabledBy = req.user.id;

    const user = await userService.disableUser(id, disabledBy);

    return res.status(200).json({
      message: 'Usuario deshabilitado exitosamente',
      user,
    });
  } catch (err) {
    if (err.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function enableUser(req, res, next) {
  try {
    const { id } = req.params;
    const enabledBy = req.user.id;

    const user = await userService.enableUser(id, enabledBy);

    return res.status(200).json({
      message: 'Usuario habilitado exitosamente',
      user,
    });
  } catch (err) {
    if (err.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function updateUserRole(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const { rolId } = req.body;
    const updatedBy = req.user.id;

    const result = await userService.updateUserRole(id, rolId, updatedBy);

    return res.status(200).json({
      message: 'Rol de usuario actualizado exitosamente',
      ...result,
    });
  } catch (err) {
    if (err.message === 'Usuario no encontrado' || err.message === 'Rol no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function getUserRoles(req, res, next) {
  try {
    const { id } = req.params;
    const roles = await userService.getUserRoles(id);
    return res.status(200).json({ roles });
  } catch (err) {
    return next(err);
  }
}

async function getUserPermissions(req, res, next) {
  try {
    const { id } = req.params;
    const permissions = await userService.getUserPermissions(id);
    return res.status(200).json({ permissions });
  } catch (err) {
    return next(err);
  }
}

async function getAllRoles(_req, res, next) {
  try {
    const roles = await userService.getAllRoles();
    return res.status(200).json({ roles });
  } catch (err) {
    return next(err);
  }
}

async function getAllPermissions(_req, res, next) {
  try {
    const permissions = await userService.getAllPermissions();
    return res.status(200).json({ permissions });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  try {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body;
    await userService.changePassword(userId, currentPassword, newPassword);
    return res.status(200).json({ message: 'Contraseña actualizada exitosamente' });
  } catch (err) {
    if (err.message === 'Contraseña actual incorrecta') {
      return res.status(400).json({ error: err.message });
    }
    if (err.message === 'Usuario no encontrado') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = {
  getMe,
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
  getAllRoles,
  getAllPermissions,
  changePassword,
};
