function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(err);
  }

  let status = err.statusCode || 500;
  let message = err.message;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'El cuerpo JSON de la peticion no es valido.';
  } else if (!err.statusCode) {
    if (err.code === 'ER_DUP_ENTRY') {
      status = 409;
      message = 'Ya existe un registro con esos datos unicos.';
    } else if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      status = 409;
      message = 'No se puede eliminar el registro porque tiene elementos relacionados.';
    } else if (
      err.code === 'ER_NO_REFERENCED_ROW_2' ||
      err.code === 'ER_BAD_NULL_ERROR' ||
      err.code === 'ER_CHECK_CONSTRAINT_VIOLATED'
    ) {
      status = 400;
      message = 'Datos invalidos, restriccion incumplida o referencia inexistente.';
    }
  }

  if (status >= 500) {
    message = 'Error interno del servidor.';
  }

  return res.status(status).json({ message });
}

module.exports = errorHandler;