// Controlador de publicaciones (noticias, eventos, anuncios)

const { validationResult } = require('express-validator');
const publicationService = require('../../services/publication.service');

async function listPublications(req, res, next) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const filters = {
      tipo: req.query.tipo,
      categoria: req.query.categoria,
    };

    const result = await publicationService.listPublications(page, limit, filters);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getPublicationById(req, res, next) {
  try {
    const { id } = req.params;

    const publication = await publicationService.getPublicationById(id);

    if (!publication) {
      return res.status(404).json({ error: 'Publicación no encontrada' });
    }

    return res.status(200).json(publication);
  } catch (err) {
    return next(err);
  }
}

async function createPublication(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const authorId = req.user.id;
    const publicationData = {
      titulo: req.body.titulo,
      contenido: req.body.contenido,
      tipo: req.body.tipo,
      categoria: req.body.categoria,
      imagen_url: req.body.imagen_url,
      fecha_publicacion: req.body.fecha_publicacion,
      fecha_expiracion: req.body.fecha_expiracion,
      estado: req.body.estado || 'borrador',
      visibilidad: req.body.visibilidad || 'publica',
      roles: req.body.roles, // Array de rol IDs si visibilidad es 'por_rol'
    };

    const publication = await publicationService.createPublication(publicationData, authorId);

    return res.status(201).json({
      message: 'Publicación creada exitosamente',
      publication,
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePublication(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const requesterId = req.user.id;
    const updateData = {
      titulo: req.body.titulo,
      contenido: req.body.contenido,
      categoria: req.body.categoria,
      imagen_url: req.body.imagen_url,
      estado: req.body.estado,
      visibilidad: req.body.visibilidad,
      fecha_expiracion: req.body.fecha_expiracion,
    };

    const publication = await publicationService.updatePublication(id, updateData, requesterId);

    return res.status(200).json({
      message: 'Publicación actualizada exitosamente',
      publication,
    });
  } catch (err) {
    if (err.message === 'Publicación no encontrada') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

async function softDeletePublication(req, res, next) {
  try {
    const { id } = req.params;
    const deletedBy = req.user.id;

    const publication = await publicationService.softDeletePublication(id, deletedBy);

    return res.status(200).json({
      message: 'Publicación eliminada exitosamente',
      publication,
    });
  } catch (err) {
    if (err.message === 'Publicación no encontrada') {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = {
  listPublications,
  getPublicationById,
  createPublication,
  updatePublication,
  softDeletePublication,
};
